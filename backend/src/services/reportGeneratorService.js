const mongoose = require('mongoose');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const { Lead, LEAD_STATUS } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { FollowUp } = require('../models/FollowUp');
const { User } = require('../models/User');
const { getAuthorizedTeamIds, buildTeamRecordFilter } = require('../utils/assigneeHelper');

const VALID_REPORT_TYPES = [
  'Overall CRM Report',
  'Lead Status Report',
  'Lead Source Report',
  'Sales Performance Report',
  'Lead Conversion Report',
  'Follow-up Report',
  'Overdue Follow-up Report'
];

const ROLE_DISPLAY = {
  admin: 'Administrator',
  manager: 'Sales Manager',
  sales_executive: 'Sales Executive',
  external: 'Admin-Authorized Recipient'
};

const formatDateShort = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
};

const buildDateRangeCond = (startDate, endDate) => {
  if (!startDate && !endDate) return null;
  const cond = {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) {
      start.setUTCHours(0, 0, 0, 0);
      cond.$gte = start;
    }
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      end.setUTCHours(23, 59, 59, 999);
      cond.$lte = end;
    }
  }
  return Object.keys(cond).length > 0 ? cond : null;
};

const combineFilters = (...parts) => {
  const valid = parts.filter((p) => p && Object.keys(p).length > 0);
  if (valid.length === 0) return {};
  if (valid.length === 1) return valid[0];
  return { $and: valid };
};

/**
 * Resolves strict RBAC scope from the RECIPIENT user object (never from frontend flags).
 */
const resolveRecipientScope = async (recipientUser) => {
  if (!recipientUser || recipientUser.role === 'admin') {
    return {
      role: recipientUser?.role || 'admin',
      scopeLabel: 'Organization-wide (Admin Clearance)',
      teamIds: null,
      leadScope: {},
      customerScope: {},
      followUpScope: {}
    };
  }

  if (recipientUser.role === 'sales_executive') {
    const uid = new mongoose.Types.ObjectId(recipientUser._id);
    const leadScope = { assignedSalesExecutive: uid };
    const customerScope = { assignedSalesExecutive: uid };
    const [leadIds, custIds] = await Promise.all([
      Lead.find(leadScope).distinct('_id'),
      Customer.find(customerScope).distinct('_id')
    ]);
    const followUpScope = {
      $or: [
        { assignedSalesExecutive: uid },
        { createdBy: uid },
        ...(leadIds.length > 0 ? [{ leadId: { $in: leadIds } }] : []),
        ...(custIds.length > 0 ? [{ customerId: { $in: custIds } }] : [])
      ]
    };
    return {
      role: 'sales_executive',
      scopeLabel: `Personal Scope (${recipientUser.userCode || ''} ${recipientUser.name})`.trim(),
      teamIds: [uid],
      leadScope,
      customerScope,
      followUpScope
    };
  }

  if (recipientUser.role === 'manager') {
    const teamIds = await getAuthorizedTeamIds(recipientUser);
    const teamFilter = buildTeamRecordFilter(teamIds);
    const [leadIds, custIds] = await Promise.all([
      Lead.find(teamFilter).distinct('_id'),
      Customer.find(teamFilter).distinct('_id')
    ]);
    const followUpScope = {
      $or: [
        { assignedSalesExecutive: { $in: teamIds } },
        { assignedSalesExecutive: null, createdBy: { $in: teamIds } },
        ...(leadIds.length > 0 ? [{ leadId: { $in: leadIds } }] : []),
        ...(custIds.length > 0 ? [{ customerId: { $in: custIds } }] : [])
      ]
    };
    return {
      role: 'manager',
      scopeLabel: `Team Scope (${recipientUser.userCode || ''} ${recipientUser.name})`.trim(),
      teamIds,
      leadScope: teamFilter,
      customerScope: teamFilter,
      followUpScope
    };
  }

  // Fallback fail-closed: personal empty scope
  const impossibleId = new mongoose.Types.ObjectId();
  return {
    role: recipientUser.role,
    scopeLabel: 'Restricted Scope',
    teamIds: [impossibleId],
    leadScope: { _id: impossibleId },
    customerScope: { _id: impossibleId },
    followUpScope: { _id: impossibleId }
  };
};

/**
 * Generates normalized, strictly RBAC-scoped structured report payload for a given recipient & reportType.
 */
const buildScopedReportPayload = async ({
  recipientUser,
  reportType,
  startDate = '',
  endDate = ''
}) => {
  if (!VALID_REPORT_TYPES.includes(reportType)) {
    throw new Error(`Unsupported report type: ${reportType}`);
  }

  const scope = await resolveRecipientScope(recipientUser);
  const dateCond = buildDateRangeCond(startDate, endDate);
  const leadMatch = combineFilters(scope.leadScope, dateCond ? { createdAt: dateCond } : null);
  const customerMatch = combineFilters(scope.customerScope, dateCond ? { createdAt: dateCond } : null);
  const fuDateCond = buildDateRangeCond(startDate, endDate);
  const fuMatch = combineFilters(scope.followUpScope, fuDateCond ? { followUpDate: fuDateCond } : null);
  const now = new Date();

  const dateRangeLabel =
    startDate || endDate
      ? `${startDate || 'Start'} to ${endDate || 'Present'}`
      : 'All Time';

  let summaryStats = [];
  let columns = [];
  let rows = [];

  if (reportType === 'Overall CRM Report') {
    const [totalLeads, convertedLeads, totalCustomers, pendingFU, overdueFU, completedFU, recentLeads] =
      await Promise.all([
        Lead.countDocuments(leadMatch),
        Lead.countDocuments(combineFilters(leadMatch, { leadStatus: 'Converted' })),
        Customer.countDocuments(customerMatch),
        FollowUp.countDocuments(combineFilters(fuMatch, { followUpStatus: 'Pending' })),
        FollowUp.countDocuments(combineFilters(fuMatch, { followUpStatus: 'Pending', followUpDate: { $lt: now } })),
        FollowUp.countDocuments(combineFilters(fuMatch, { followUpStatus: 'Completed' })),
        Lead.find(leadMatch)
          .populate('assignedSalesExecutive', 'name userCode role')
          .sort({ createdAt: -1 })
          .limit(200)
          .lean()
      ]);

    const convRate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(2) : '0.00';
    summaryStats = [
      { label: 'Total Leads', value: totalLeads },
      { label: 'Converted Leads', value: convertedLeads },
      { label: 'Conversion Rate', value: `${convRate}%` },
      { label: 'Total Customers', value: totalCustomers },
      { label: 'Pending Follow-ups', value: pendingFU },
      { label: 'Overdue Follow-ups', value: overdueFU },
      { label: 'Completed Follow-ups', value: completedFU }
    ];
    columns = ['Lead Name', 'Company', 'Phone', 'Source', 'Status', 'Priority', 'Owner', 'Created'];
    rows = recentLeads.map((l) => [
      l.customerName,
      l.companyName || '—',
      l.phoneNumber,
      l.leadSource,
      l.leadStatus,
      l.priority || 'Medium',
      l.assignedSalesExecutive
        ? `${l.assignedSalesExecutive.userCode || ''} ${l.assignedSalesExecutive.name}`.trim()
        : 'Unassigned',
      formatDateShort(l.createdAt)
    ]);
  } else if (reportType === 'Lead Status Report') {
    const [totalLeads, agg, leadDocs] = await Promise.all([
      Lead.countDocuments(leadMatch),
      Lead.aggregate([
        { $match: leadMatch },
        { $group: { _id: '$leadStatus', count: { $sum: 1 } } }
      ]),
      Lead.find(leadMatch)
        .populate('assignedSalesExecutive', 'name userCode')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
    ]);
    const counts = new Map(agg.map((a) => [a._id, a.count]));
    summaryStats = [
      { label: 'Total Leads', value: totalLeads },
      ...LEAD_STATUS.map((st) => ({ label: st, value: counts.get(st) || 0 }))
    ];
    columns = ['Lead Name', 'Company', 'Phone', 'Status', 'Priority', 'Owner', 'Created'];
    rows = leadDocs.map((l) => [
      l.customerName,
      l.companyName || '—',
      l.phoneNumber,
      l.leadStatus,
      l.priority || 'Medium',
      l.assignedSalesExecutive
        ? `${l.assignedSalesExecutive.userCode || ''} ${l.assignedSalesExecutive.name}`.trim()
        : 'Unassigned',
      formatDateShort(l.createdAt)
    ]);
  } else if (reportType === 'Lead Source Report') {
    const agg = await Lead.aggregate([
      { $match: leadMatch },
      {
        $group: {
          _id: '$leadSource',
          totalLeads: { $sum: 1 },
          convertedLeads: { $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] } },
          lostLeads: { $sum: { $cond: [{ $eq: ['$leadStatus', 'Lost'] }, 1, 0] } }
        }
      },
      { $sort: { totalLeads: -1 } }
    ]);
    const totalLeads = agg.reduce((acc, s) => acc + s.totalLeads, 0);
    summaryStats = [
      { label: 'Total Leads', value: totalLeads },
      { label: 'Lead Sources Tracked', value: agg.length }
    ];
    columns = ['Lead Source', 'Total Leads', 'Converted', 'Lost', 'Conversion Rate', 'Share %'];
    rows = agg.map((item) => {
      const rate = item.totalLeads > 0 ? ((item.convertedLeads / item.totalLeads) * 100).toFixed(2) : '0.00';
      const share = totalLeads > 0 ? ((item.totalLeads / totalLeads) * 100).toFixed(2) : '0.00';
      return [item._id || 'Other', item.totalLeads, item.convertedLeads, item.lostLeads, `${rate}%`, `${share}%`];
    });
  } else if (reportType === 'Sales Performance Report') {
    const userFilter =
      scope.role === 'admin'
        ? { role: { $in: ['manager', 'sales_executive'] } }
        : { _id: { $in: scope.teamIds } };

    const fuAggMatch =
      scope.role === 'admin'
        ? {}
        : { assignedSalesExecutive: { $in: scope.teamIds } };

    const [teamUsers, leadStats, custStats, fuStats] = await Promise.all([
      User.find(userFilter).select('userCode name email role isActive').sort({ userCode: 1 }).lean(),
      Lead.aggregate([
        { $match: leadMatch },
        {
          $group: {
            _id: '$assignedSalesExecutive',
            totalLeads: { $sum: 1 },
            convertedLeads: { $sum: { $cond: [{ $eq: ['$leadStatus', 'Converted'] }, 1, 0] } },
            activeLeads: {
              $sum: { $cond: [{ $not: [{ $in: ['$leadStatus', ['Converted', 'Lost']] }] }, 1, 0] }
            }
          }
        }
      ]),
      Customer.aggregate([
        { $match: customerMatch },
        { $group: { _id: '$assignedSalesExecutive', totalCustomers: { $sum: 1 } } }
      ]),
      FollowUp.aggregate([
        { $match: fuAggMatch },
        {
          $group: {
            _id: '$assignedSalesExecutive',
            completed: { $sum: { $cond: [{ $eq: ['$followUpStatus', 'Completed'] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $eq: ['$followUpStatus', 'Pending'] }, 1, 0] } },
            overdue: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$followUpStatus', 'Pending'] }, { $lt: ['$followUpDate', now] }] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ])
    ]);

    const leadMap = new Map(leadStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));
    const custMap = new Map(custStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));
    const fuMap = new Map(fuStats.filter((x) => x._id).map((x) => [x._id.toString(), x]));

    summaryStats = [{ label: 'Team Members Included', value: teamUsers.length }];
    columns = [
      'User ID',
      'Name',
      'Role',
      'Total Leads',
      'Active',
      'Converted',
      'Conv. Rate',
      'Customers',
      'Completed F/U',
      'Overdue F/U'
    ];
    rows = teamUsers.map((u) => {
      const uid = u._id.toString();
      const l = leadMap.get(uid) || { totalLeads: 0, activeLeads: 0, convertedLeads: 0 };
      const c = custMap.get(uid) || { totalCustomers: 0 };
      const f = fuMap.get(uid) || { completed: 0, pending: 0, overdue: 0 };
      const rate = l.totalLeads > 0 ? ((l.convertedLeads / l.totalLeads) * 100).toFixed(2) : '0.00';
      return [
        u.userCode || '—',
        u.name,
        ROLE_DISPLAY[u.role] || u.role,
        l.totalLeads,
        l.activeLeads,
        l.convertedLeads,
        `${rate}%`,
        c.totalCustomers,
        f.completed,
        f.overdue
      ];
    });
  } else if (reportType === 'Lead Conversion Report') {
    const convMatch = combineFilters(customerMatch, { sourceLead: { $ne: null } });
    const [totalLeads, convertedLeads, conversions] = await Promise.all([
      Lead.countDocuments(leadMatch),
      Lead.countDocuments(combineFilters(leadMatch, { leadStatus: 'Converted' })),
      Customer.find(convMatch)
        .populate('sourceLead', 'customerName leadSource createdAt')
        .populate('assignedSalesExecutive', 'name userCode')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
    ]);
    const rate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(2) : '0.00';
    summaryStats = [
      { label: 'Total Leads', value: totalLeads },
      { label: 'Converted Leads', value: convertedLeads },
      { label: 'Conversion Rate', value: `${rate}%` }
    ];
    columns = ['Customer Name', 'Company', 'Phone', 'Source', 'Owner', 'Status', 'Converted Date'];
    rows = conversions.map((c) => [
      c.customerName,
      c.companyName || '—',
      c.phoneNumber,
      c.sourceLead?.leadSource || '—',
      c.assignedSalesExecutive
        ? `${c.assignedSalesExecutive.userCode || ''} ${c.assignedSalesExecutive.name}`.trim()
        : '—',
      c.customerStatus,
      formatDateShort(c.createdAt)
    ]);
  } else {
    // Follow-up Report or Overdue Follow-up Report
    const isOverdueOnly = reportType === 'Overdue Follow-up Report';
    const finalFuMatch = isOverdueOnly
      ? combineFilters(fuMatch, { followUpStatus: 'Pending', followUpDate: { $lt: now } })
      : fuMatch;

    const [followUps, totalCount, pendingCount, completedCount] = await Promise.all([
      FollowUp.find(finalFuMatch)
        .populate('leadId', 'customerName companyName')
        .populate('customerId', 'customerName companyName')
        .populate('assignedSalesExecutive', 'name userCode')
        .sort({ followUpDate: -1 })
        .limit(200)
        .lean(),
      FollowUp.countDocuments(finalFuMatch),
      FollowUp.countDocuments(combineFilters(finalFuMatch, { followUpStatus: 'Pending' })),
      FollowUp.countDocuments(combineFilters(finalFuMatch, { followUpStatus: 'Completed' }))
    ]);

    summaryStats = isOverdueOnly
      ? [{ label: 'Total Overdue Follow-ups', value: totalCount }]
      : [
          { label: 'Total Follow-ups', value: totalCount },
          { label: 'Pending', value: pendingCount },
          { label: 'Completed', value: completedCount }
        ];
    columns = ['Contact', 'Type', 'Scheduled Date', 'Status', 'Assignee', 'Notes'];
    rows = followUps.map((f) => [
      f.leadId?.customerName || f.customerId?.customerName || '—',
      f.followUpType,
      formatDateShort(f.followUpDate),
      f.followUpStatus === 'Pending' && new Date(f.followUpDate) < now ? 'Overdue' : f.followUpStatus,
      f.assignedSalesExecutive
        ? `${f.assignedSalesExecutive.userCode || ''} ${f.assignedSalesExecutive.name}`.trim()
        : '—',
      String(f.discussionNotes || '').slice(0, 80)
    ]);
  }

  return {
    reportType,
    generatedAt: now,
    dateRangeLabel,
    scopeSummary: scope.scopeLabel,
    recipientRole: scope.role,
    summaryStats,
    columns,
    rows
  };
};

/**
 * Generates an in-memory PDF buffer for any scoped report payload using PDFKit.
 */
const generatePdfBuffer = (payload) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header Banner
      doc.rect(0, 0, doc.page.width, 76).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('Flareminds Lead Management CRM', 40, 20);
      doc
        .fillColor('#93c5fd')
        .fontSize(11)
        .font('Helvetica')
        .text(`${payload.reportType}  |  ${payload.scopeSummary}`, 40, 46);

      doc
        .fillColor('#475569')
        .fontSize(9)
        .text(
          `Date Range: ${payload.dateRangeLabel}    |    Generated: ${payload.generatedAt.toISOString().replace('T', ' ').slice(0, 19)} UTC`,
          40,
          90
        );

      // Summary Pills Row
      let y = 112;
      if (payload.summaryStats && payload.summaryStats.length > 0) {
        let x = 40;
        const boxW = Math.min(115, (doc.page.width - 80 - (payload.summaryStats.length - 1) * 8) / payload.summaryStats.length);
        payload.summaryStats.forEach((stat) => {
          doc.roundedRect(x, y, boxW, 44, 5).fillAndStroke('#f8fafc', '#cbd5e1');
          doc.fillColor('#64748b').fontSize(7.5).font('Helvetica-Bold').text(String(stat.label).toUpperCase(), x + 7, y + 7, { width: boxW - 14, ellipsis: true });
          doc.fillColor('#0f172a').fontSize(13).font('Helvetica-Bold').text(String(stat.value), x + 7, y + 21, { width: boxW - 14 });
          x += boxW + 8;
        });
        y += 60;
      }

      // Table Header & Rows
      const tableWidth = doc.page.width - 80;
      const colCount = Math.max(1, payload.columns.length);
      const colW = tableWidth / colCount;

      const drawHeader = (posY) => {
        doc.rect(40, posY, tableWidth, 22).fill('#1e293b');
        doc.fillColor('#ffffff').fontSize(8.5).font('Helvetica-Bold');
        payload.columns.forEach((col, i) => {
          doc.text(String(col), 44 + i * colW, posY + 7, { width: colW - 8, ellipsis: true });
        });
        return posY + 24;
      };

      y = drawHeader(y);

      if (payload.rows.length === 0) {
        doc.fillColor('#64748b').fontSize(10).font('Helvetica').text('No matching records found for this scope and date range.', 40, y + 12);
      } else {
        payload.rows.forEach((row, idx) => {
          if (y > doc.page.height - 55) {
            doc.addPage({ margin: 40, size: 'A4', layout: 'landscape' });
            y = drawHeader(40);
          }
          if (idx % 2 === 1) {
            doc.rect(40, y - 2, tableWidth, 18).fill('#f8fafc');
          }
          doc.fillColor('#1e293b').fontSize(8).font('Helvetica');
          row.forEach((cell, i) => {
            doc.text(String(cell ?? '—'), 44 + i * colW, y + 3, { width: colW - 8, ellipsis: true });
          });
          y += 18;
        });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

/**
 * Generates an in-memory Excel (.xlsx) workbook buffer using ExcelJS.
 */
const generateExcelBuffer = async (payload) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Flareminds CRM';
  workbook.created = payload.generatedAt;

  // Sheet 1: Report Summary
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 32 },
    { header: 'Value', key: 'value', width: 42 }
  ];
  summarySheet.addRow({ metric: 'Report Type', value: payload.reportType });
  summarySheet.addRow({ metric: 'Authorization Scope', value: payload.scopeSummary });
  summarySheet.addRow({ metric: 'Date Range', value: payload.dateRangeLabel });
  summarySheet.addRow({ metric: 'Generated At (UTC)', value: payload.generatedAt.toISOString() });
  summarySheet.addRow({ metric: '', value: '' });
  (payload.summaryStats || []).forEach((s) => {
    summarySheet.addRow({ metric: s.label, value: s.value });
  });
  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  // Sheet 2: Detailed Records
  const detailSheet = workbook.addWorksheet('Report Data');
  const headerRow = detailSheet.addRow(payload.columns);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };

  payload.rows.forEach((row) => {
    detailSheet.addRow(row);
  });

  detailSheet.columns.forEach((col) => {
    let maxLen = 14;
    col.eachCell({ includeEmpty: true }, (cell) => {
      const len = String(cell.value || '').length;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(42, maxLen + 4);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
};

const generateAttachmentForRecipient = async ({
  recipientUser,
  reportType,
  fileFormat = 'PDF',
  startDate = '',
  endDate = ''
}) => {
  const payload = await buildScopedReportPayload({
    recipientUser,
    reportType,
    startDate,
    endDate
  });

  const safeSlug = reportType.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const stamp = payload.generatedAt.toISOString().slice(0, 10);

  if (fileFormat === 'Excel') {
    const buffer = await generateExcelBuffer(payload);
    return {
      payload,
      buffer,
      filename: `${safeSlug}-${stamp}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      attachmentType: 'Excel'
    };
  }

  const buffer = await generatePdfBuffer(payload);
  return {
    payload,
    buffer,
    filename: `${safeSlug}-${stamp}.pdf`,
    mimeType: 'application/pdf',
    attachmentType: 'PDF'
  };
};

module.exports = {
  VALID_REPORT_TYPES,
  buildScopedReportPayload,
  generatePdfBuffer,
  generateExcelBuffer,
  generateAttachmentForRecipient
};
