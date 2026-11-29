const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { EmailConfig, decryptSecret } = require('../models/EmailConfig');
const { EmailHistory } = require('../models/EmailHistory');
const { generateAttachmentForRecipient } = require('./reportGeneratorService');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_LABELS = {
  admin: 'Administrator',
  manager: 'Sales Manager',
  sales_executive: 'Sales Executive',
  external: 'External Recipient'
};

/**
 * Normalizes SMTP password/App Password strings cleanly.
 * Strips internal whitespace for Gmail accounts (e.g. 16-char Google App Passwords displayed in 4-char groups).
 */
const normalizeSmtpPass = (host, pass) => {
  if (!pass) return '';
  const trimmed = String(pass).trim();
  if (!trimmed) return '';
  if (String(host || '').toLowerCase().includes('gmail.com')) {
    return trimmed.replace(/\s+/g, '');
  }
  return trimmed;
};

/**
 * Resolves runtime SMTP configuration with strict precedence:
 * 1. Explicit test override (when testing unsaved form settings via Admin test endpoint)
 * 2. Admin Email Settings saved in MongoDB (EmailConfig collection)
 * 3. Backend environment variables (.env) as fallback
 * Never overrides saved Admin DB settings with empty environment variables.
 */
const resolveSmtpConfig = async (overrideCfg = null) => {
  const dbConfig = await EmailConfig.findOne({ key: 'default' }).select('+smtpPassEncrypted').lean();

  let baseCfg;
  let decryptionError = false;

  if (dbConfig && dbConfig.smtpHost && dbConfig.smtpUser) {
    const dbPassRaw = dbConfig.smtpPassEncrypted ? decryptSecret(dbConfig.smtpPassEncrypted) : '';
    if (dbConfig.smtpPassEncrypted && !dbPassRaw) {
      decryptionError = true;
    }
    const smtpHost = dbConfig.smtpHost.trim();
    const smtpPort = Number(dbConfig.smtpPort || 587);
    const smtpUser = dbConfig.smtpUser.trim();
    const senderName = (dbConfig.senderName || 'Lead Management CRM').trim();
    const senderEmail = (dbConfig.senderEmail || smtpUser || '').trim();

    baseCfg = {
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass: normalizeSmtpPass(smtpHost, dbPassRaw),
      senderName,
      senderEmail,
      source: 'database',
      decryptionError
    };
  } else {
    const envUser = (process.env.SMTP_USER || '').trim();
    const envRawPass = process.env.SMTP_PASS || '';
    const envFrom = (process.env.SMTP_FROM || envUser || '').trim();
    const envHost = (process.env.SMTP_HOST || '').trim() || 'smtp.gmail.com';
    const envPort = Number(process.env.SMTP_PORT || 587);
    const envPass = normalizeSmtpPass(envHost, envRawPass);
    const hasEnvCreds = Boolean(envUser || envPass || process.env.SMTP_FROM);

    baseCfg = {
      smtpHost: envHost,
      smtpPort: envPort,
      smtpUser: envUser,
      smtpPass: envPass,
      senderName: 'Lead Management CRM',
      senderEmail: envFrom,
      source: hasEnvCreds ? 'environment' : 'unconfigured',
      decryptionError: false
    };
  }

  if (overrideCfg && typeof overrideCfg === 'object') {
    const hasOverrideValue = ['smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'senderName', 'senderEmail'].some(
      (k) => overrideCfg[k] !== undefined && String(overrideCfg[k]).trim() !== ''
    );

    if (hasOverrideValue) {
      const smtpHost = overrideCfg.smtpHost ? String(overrideCfg.smtpHost).trim() : baseCfg.smtpHost;
      const smtpPort = overrideCfg.smtpPort ? Number(overrideCfg.smtpPort) : baseCfg.smtpPort;
      const smtpUser = overrideCfg.smtpUser !== undefined ? String(overrideCfg.smtpUser).trim() : baseCfg.smtpUser;
      const rawPass =
        overrideCfg.smtpPass && String(overrideCfg.smtpPass).trim() !== ''
          ? overrideCfg.smtpPass
          : baseCfg.smtpPass;
      const senderName =
        overrideCfg.senderName && String(overrideCfg.senderName).trim() !== ''
          ? String(overrideCfg.senderName).trim()
          : baseCfg.senderName;
      const senderEmail =
        overrideCfg.senderEmail !== undefined
          ? String(overrideCfg.senderEmail).trim()
          : baseCfg.senderEmail || smtpUser;

      return {
        smtpHost,
        smtpPort,
        smtpUser,
        smtpPass: normalizeSmtpPass(smtpHost, rawPass),
        senderName,
        senderEmail,
        source: 'request',
        decryptionError: !rawPass && baseCfg.decryptionError
      };
    }
  }

  return baseCfg;
};

const collectConfigValidationErrors = (cfg) => {
  const issues = [];
  if (!cfg.smtpHost) {
    issues.push({ field: 'smtpHost', message: 'SMTP Host (e.g. smtp.gmail.com) is not configured' });
  }
  if (!cfg.smtpPort || Number.isNaN(cfg.smtpPort) || cfg.smtpPort < 1 || cfg.smtpPort > 65535) {
    issues.push({ field: 'smtpPort', message: 'Valid SMTP Port (1-65535, e.g. 587) is required' });
  }
  if (!cfg.smtpUser) {
    issues.push({ field: 'smtpUser', message: 'SMTP Username (Gmail address / SMTP_USER) is not configured' });
  }
  if (!cfg.smtpPass) {
    issues.push({
      field: 'smtpPass',
      message: cfg.decryptionError
        ? 'Stored SMTP Password could not be decrypted (check JWT_SECRET/SMTP_ENCRYPTION_KEY and re-save settings)'
        : 'SMTP Password (16-char Google App Password / SMTP_PASS) is not configured'
    });
  }
  if (!cfg.senderEmail || !EMAIL_REGEX.test(cfg.senderEmail)) {
    issues.push({ field: 'senderEmail', message: 'Valid Sender Email (SMTP_FROM) is not configured' });
  }
  return issues;
};

const validateSmtpConfig = (cfg) => {
  const issues = collectConfigValidationErrors(cfg);
  return issues.length > 0 ? issues[0].message : null;
};

/**
 * Returns sanitized SMTP configuration safe for Admin frontend responses (passwords never exposed).
 */
const getSafeEmailSettings = async () => {
  const cfg = await resolveSmtpConfig();
  const issues = collectConfigValidationErrors(cfg);
  return {
    smtpHost: cfg.smtpHost || 'smtp.gmail.com',
    smtpPort: cfg.smtpPort || 587,
    smtpUser: cfg.smtpUser,
    hasPassword: Boolean(cfg.smtpPass),
    senderName: cfg.senderName || 'Lead Management CRM',
    senderEmail: cfg.senderEmail,
    isConfigured: issues.length === 0,
    configStatusMessage: issues.length > 0 ? issues[0].message : 'SMTP configuration ready',
    source: cfg.source
  };
};

/**
 * Creates a Nodemailer transport configured cleanly for Gmail STARTTLS (587) or SSL (465) with safe timeouts.
 */
const createTransporterFromConfig = (cfg) => {
  const issues = collectConfigValidationErrors(cfg);
  if (issues.length > 0) {
    const setupHint =
      cfg.source === 'unconfigured'
        ? ' Save Gmail credentials in Admin Email Settings or set SMTP_USER, SMTP_PASS, and SMTP_FROM in backend/.env.'
        : '';
    const err = new Error(`${issues.map((i) => i.message).join('; ')}.${setupHint}`.trim());
    err.statusCode = 400;
    err.errors = issues;
    throw err;
  }

  const isSslPort = Number(cfg.smtpPort) === 465;

  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: Number(cfg.smtpPort),
    secure: isSslPort, // false for STARTTLS (port 587), true for SSL (port 465)
    requireTLS: Number(cfg.smtpPort) === 587, // Enforce STARTTLS upgrade for Gmail port 587
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass
    },
    tls: {
      minVersion: 'TLSv1.2'
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });
};

const renderHtmlShell = ({ title, subtitle, bodyHtml }) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px;background-color:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="background:linear-gradient(90deg,#0f172a,#1e3a8a);padding:24px 28px;color:#ffffff;">
      <p style="margin:0 0 4px 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;">Lead Management CRM</p>
      <h1 style="margin:0;font-size:20px;font-weight:700;">${title}</h1>
      ${subtitle ? `<p style="margin:6px 0 0 0;font-size:13px;color:#cbd5e1;">${subtitle}</p>` : ''}
    </div>
    <div style="padding:24px 28px;font-size:14px;line-height:1.6;color:#334155;">
      ${bodyHtml}
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 28px;font-size:12px;color:#64748b;">
      This automated email was sent securely by Lead Management CRM. Please do not share sensitive credentials.
    </div>
  </div>
</body>
</html>
`;

const scrubSecretText = (text, cfg = null) => {
  let safe = String(text || '');
  if (cfg?.smtpPass) {
    safe = safe.split(cfg.smtpPass).join('[REDACTED]');
  }
  return safe;
};

/**
 * Classifies SMTP / Nodemailer failures into appropriate HTTP status codes and readable user messages
 * without leaking credentials.
 */
const classifySmtpError = (err, cfg = null) => {
  const code = String(err?.code || '').toUpperCase();
  const responseCode = Number(err?.responseCode || 0);
  const rawResponse = scrubSecretText(err?.response || '', cfg);
  const rawMsg = scrubSecretText(err?.message || 'Email delivery failed', cfg);
  const lower = `${rawMsg} ${rawResponse}`.toLowerCase();

  if (err?.statusCode === 400 && !code && !responseCode) {
    return { statusCode: 400, message: rawMsg.slice(0, 350) };
  }
  if (
    code === 'EAUTH' ||
    responseCode === 535 ||
    lower.includes('username and password not accepted') ||
    lower.includes('invalid login')
  ) {
    return {
      statusCode: 502,
      message:
        'SMTP authentication failed. Verify your Gmail address and use a 16-character Gmail App Password (2-Step Verification required), not your regular Gmail password.'
    };
  }
  if (code === 'ETIMEDOUT' || lower.includes('timeout')) {
    return {
      statusCode: 504,
      message: `SMTP connection timed out reaching ${cfg?.smtpHost || 'SMTP server'}:${cfg?.smtpPort || 587}. Check network/firewall access.`
    };
  }
  if (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ECONNECTION' ||
    code === 'EACCES' ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('econnection') ||
    lower.includes('eacces')
  ) {
    return {
      statusCode: 502,
      message: `Unable to connect to SMTP server (${cfg?.smtpHost || 'host'}:${cfg?.smtpPort || ''}). Check SMTP Host and Port settings.`
    };
  }
  if (
    lower.includes('5.4.5') ||
    lower.includes('daily user sending limit exceeded') ||
    lower.includes('sending limit') ||
    lower.includes('quota exceeded')
  ) {
    return {
      statusCode: 429,
      message:
        'Gmail daily sending limit exceeded (SMTP 550 5.4.5). Use a different Gmail account in Admin Email Settings or wait until Google resets your daily quota.'
    };
  }
  if (
    responseCode === 553 ||
    lower.includes('5.1.1') ||
    lower.includes('does not exist') ||
    lower.includes('user unknown') ||
    lower.includes('no such user') ||
    lower.includes('recipient address rejected')
  ) {
    const detail = (rawResponse || rawMsg).replace(/\s+/g, ' ').trim();
    return {
      statusCode: 400,
      message: `SMTP server rejected the recipient or sender email address (${detail.slice(0, 180)}). Check email validity.`
    };
  }
  if (code === 'EENVELOPE' || responseCode === 550 || responseCode === 552 || responseCode === 554) {
    const detail = (rawResponse || rawMsg).replace(/\s+/g, ' ').trim();
    return {
      statusCode: 502,
      message: `Gmail SMTP rejected the email (${responseCode || code}): ${detail.slice(0, 260)}`
    };
  }

  return {
    statusCode: err?.statusCode || 502,
    message: (rawResponse || rawMsg).slice(0, 350)
  };
};

const sanitizeErrorMessage = (err, cfg = null) => classifySmtpError(err, cfg).message;

let smtpAttemptSequence = 0;

const parseSmtpResponseCode = (infoOrResponse) => {
  if (!infoOrResponse) return null;
  if (typeof infoOrResponse === 'number') return infoOrResponse;
  const text = String(infoOrResponse.response || infoOrResponse || '');
  const match = text.match(/\b(\d{3})\b/);
  return match ? Number(match[1]) : null;
};

const buildSafeSmtpDiagnostic = ({
  context,
  reportType,
  recipientCount = 1,
  requestId = null,
  attemptNumber,
  smtpResponseCode = null,
  status,
  cfg = null,
  extra = {}
}) => ({
  timestamp: new Date().toISOString(),
  context,
  reportType: reportType || 'Unknown',
  recipientCount: Number(recipientCount) || 1,
  requestId: requestId || 'internal',
  attemptNumber,
  smtpResponseCode,
  status,
  smtpHost: cfg?.smtpHost || '',
  smtpPort: cfg?.smtpPort || '',
  smtpUser: cfg?.smtpUser || '',
  source: cfg?.source || '',
  ...extra
});

const logSmtpFailure = (context, err, cfg = null, meta = {}) => {
  const classified = classifySmtpError(err, cfg);
  const payload = buildSafeSmtpDiagnostic({
    context,
    reportType: meta.reportType,
    recipientCount: meta.recipientCount,
    requestId: meta.requestId,
    attemptNumber: meta.attemptNumber,
    smtpResponseCode: err?.responseCode || parseSmtpResponseCode(err?.response),
    status: 'Failed',
    cfg,
    extra: {
      recipientEmail: meta.recipientEmail || null,
      code: err?.code || null,
      command: err?.command || null,
      response: scrubSecretText(err?.response || '', cfg).replace(/\s+/g, ' ').slice(0, 240),
      resolvedStatus: classified.statusCode,
      message: classified.message
    }
  });
  console.error(`[SMTP DIAGNOSTIC] ${context}:`, payload);
  return classified;
};

const logSmtpSuccess = (context, info, cfg = null, meta = {}) => {
  const payload = buildSafeSmtpDiagnostic({
    context,
    reportType: meta.reportType,
    recipientCount: meta.recipientCount,
    requestId: meta.requestId,
    attemptNumber: meta.attemptNumber,
    smtpResponseCode: parseSmtpResponseCode(info) || 250,
    status: 'Sent',
    cfg,
    extra: {
      recipientEmail: meta.recipientEmail || null,
      messageId: info?.messageId || null
    }
  });
  console.info(`[SMTP DIAGNOSTIC] ${context}:`, payload);
};

/**
 * Verifies SMTP transport connectivity & authentication before sending.
 */
const verifyAndGetTransporter = async (cfg) => {
  const transporter = createTransporterFromConfig(cfg);
  await transporter.verify();
  return transporter;
};

/**
 * Verifies real SMTP connection and sends an Admin test email, logging delivery history.
 */
const sendTestEmail = async ({
  toEmail,
  sentBy,
  smtpOverride = null,
  requestId = null,
  recipientCount = 1
}) => {
  if (!toEmail || !EMAIL_REGEX.test(String(toEmail).trim())) {
    const err = new Error('Please provide a valid recipient email address for testing');
    err.statusCode = 400;
    err.errors = [{ field: 'toEmail', message: 'Valid recipient email address is required' }];
    throw err;
  }

  const normalizedTo = String(toEmail).trim().toLowerCase();
  const cfg = await resolveSmtpConfig(smtpOverride);
  const resolvedRequestId = requestId || crypto.randomUUID();
  const attemptNumber = ++smtpAttemptSequence;

  try {
    const transporter = await verifyAndGetTransporter(cfg);

    const text = [
      'Hello,',
      '',
      'This is a test email from the Lead Management CRM.',
      '',
      'Your SMTP configuration is working successfully.',
      '',
      'Regards,',
      cfg.senderName || 'Lead Management CRM'
    ].join('\n');

    const html = renderHtmlShell({
      title: 'CRM SMTP Connection Test',
      subtitle: 'Real SMTP transport verified successfully',
      bodyHtml: `
        <p>Hello,</p>
        <p>This is a test email from the Lead Management CRM.</p>
        <p><strong>Your SMTP configuration is working successfully.</strong></p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;">
          <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">SMTP Host</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${cfg.smtpHost}:${cfg.smtpPort} (STARTTLS/TLS)</td></tr>
          <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Sender</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${cfg.senderName} &lt;${cfg.senderEmail}&gt;</td></tr>
          <tr><td style="padding:8px 12px;font-weight:600;">Tested At (UTC)</td><td style="padding:8px 12px;">${new Date().toISOString()}</td></tr>
        </table>
        <p>Regards,<br/>${cfg.senderName || 'Lead Management CRM'}</p>
      `
    });

    const info = await transporter.sendMail({
      from: { name: cfg.senderName || 'Lead Management CRM', address: cfg.senderEmail },
      to: normalizedTo,
      subject: 'CRM SMTP Connection Test',
      text,
      html
    });

    logSmtpSuccess('sendTestEmail', info, cfg, {
      reportType: 'SMTP Test Email',
      recipientCount,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: normalizedTo
    });

    const history = await EmailHistory.create({
      recipientName: 'SMTP Test Recipient',
      recipientEmail: normalizedTo,
      recipientRole: 'admin',
      reportType: 'SMTP Test Email',
      attachmentType: 'None',
      deliveryStatus: 'Sent',
      scopeSummary: 'System Test',
      sentBy: sentBy || null
    });

    return { success: true, history };
  } catch (err) {
    const classified = logSmtpFailure('sendTestEmail', err, cfg, {
      reportType: 'SMTP Test Email',
      recipientCount,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: normalizedTo
    });
    if (err.statusCode !== 400) {
      await EmailHistory.create({
        recipientName: 'SMTP Test Recipient',
        recipientEmail: normalizedTo,
        recipientRole: 'admin',
        reportType: 'SMTP Test Email',
        attachmentType: 'None',
        deliveryStatus: 'Failed',
        scopeSummary: 'System Test',
        errorMessage: classified.message,
        sentBy: sentBy || null
      });
    }
    const outErr = new Error(classified.message);
    outErr.statusCode = classified.statusCode;
    if (err.errors) outErr.errors = err.errors;
    throw outErr;
  }
};

/**
 * Sends a branded account invitation email to a newly created CRM user via real SMTP.
 */
const sendUserInvitation = async ({
  userDoc,
  temporaryPassword = null,
  sentBy = null,
  requestId = null
}) => {
  const loginUrl = `${(process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '')}/login`;
  const roleLabel = ROLE_LABELS[userDoc.role] || userDoc.role;
  const cfg = await resolveSmtpConfig();
  const resolvedRequestId = requestId || crypto.randomUUID();
  const attemptNumber = ++smtpAttemptSequence;

  const html = renderHtmlShell({
    title: 'Welcome to Lead Management CRM',
    subtitle: `Your ${roleLabel} account (${userDoc.userCode}) is active`,
    bodyHtml: `
      <p>Hello <strong>${userDoc.name}</strong>,</p>
      <p>An Administrator has created your CRM workspace account. Below are your account details:</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;">
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">User ID</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${userDoc.userCode}</td></tr>
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Email</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${userDoc.email}</td></tr>
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Role</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${roleLabel}</td></tr>
        ${temporaryPassword
        ? `<tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Temporary Password</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${temporaryPassword}</td></tr>`
        : ''
      }
        <tr><td style="padding:8px 12px;font-weight:600;">Login URL</td><td style="padding:8px 12px;"><a href="${loginUrl}" style="color:#2563eb;">${loginUrl}</a></td></tr>
      </table>
      <p style="margin:18px 0 0 0;">Sign in using your email and password to access your role-specific CRM dashboard.</p>
    `
  });

  try {
    const transporter = await verifyAndGetTransporter(cfg);
    const info = await transporter.sendMail({
      from: { name: cfg.senderName || 'Lead Management CRM', address: cfg.senderEmail },
      to: userDoc.email,
      subject: `Welcome to Lead Management CRM — Account Created (${userDoc.userCode})`,
      html
    });

    logSmtpSuccess('sendUserInvitation', info, cfg, {
      reportType: 'User Invitation',
      recipientCount: 1,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: userDoc.email
    });

    await EmailHistory.create({
      recipientUser: userDoc._id,
      recipientName: userDoc.name,
      recipientEmail: userDoc.email,
      recipientRole: userDoc.role,
      reportType: 'User Invitation',
      attachmentType: 'None',
      deliveryStatus: 'Sent',
      scopeSummary: `Onboarding Invitation (${roleLabel})`,
      sentBy
    });

    return { attempted: true, deliveryStatus: 'Sent', message: `Invitation sent to ${userDoc.email}` };
  } catch (err) {
    const classified = logSmtpFailure('sendUserInvitation', err, cfg, {
      reportType: 'User Invitation',
      recipientCount: 1,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: userDoc.email
    });
    await EmailHistory.create({
      recipientUser: userDoc._id,
      recipientName: userDoc.name,
      recipientEmail: userDoc.email,
      recipientRole: userDoc.role,
      reportType: 'User Invitation',
      attachmentType: 'None',
      deliveryStatus: 'Failed',
      scopeSummary: `Onboarding Invitation (${roleLabel})`,
      errorMessage: classified.message,
      sentBy
    });

    return {
      attempted: true,
      deliveryStatus: 'Failed',
      message: `Account created, but invitation email failed: ${classified.message}`
    };
  }
};

/**
 * Sends a secure account activation / password setup invitation email to a newly created CRM customer.
 * Never logs or exposes activation tokens or passwords.
 */
const sendCustomerInvitation = async ({
  customerDoc,
  activationUrl,
  sentBy = null,
  requestId = null,
  expiryHours = 24
}) => {
  const targetEmail = (customerDoc?.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(targetEmail)) {
    return {
      attempted: false,
      deliveryStatus: 'Skipped',
      statusCode: 400,
      message: 'Customer does not have a valid email address for invitation delivery'
    };
  }

  const cfg = await resolveSmtpConfig();
  const resolvedRequestId = requestId || crypto.randomUUID();
  const attemptNumber = ++smtpAttemptSequence;

  const text = [
    `Hello ${customerDoc.customerName},`,
    '',
    'Your customer profile has been created in Lead Management CRM.',
    `Please set your password and activate your customer portal access using the secure link below (valid for ${expiryHours} hours):`,
    activationUrl,
    '',
    'If you did not expect this email, please ignore it.',
    '',
    'Regards,',
    cfg.senderName || 'Lead Management CRM'
  ].join('\n');

  const html = renderHtmlShell({
    title: 'Welcome to Lead Management CRM',
    subtitle: 'Complete your customer account activation',
    bodyHtml: `
      <p>Hello <strong>${customerDoc.customerName}</strong>,</p>
      <p>Your customer profile has been created in Lead Management CRM. Click the button below to set your password and activate your account:</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;">
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Customer Name</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${customerDoc.customerName}</td></tr>
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Registered Email</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${targetEmail}</td></tr>
        <tr><td style="padding:8px 12px;font-weight:600;">Setup Link Validity</td><td style="padding:8px 12px;">${expiryHours} hours (single-use secure link)</td></tr>
      </table>
      <p style="margin:20px 0;">
        <a href="${activationUrl}" style="display:inline-block;padding:11px 22px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Set Password &amp; Activate Account</a>
      </p>
      <p style="font-size:12px;color:#64748b;word-break:break-all;">Or copy and open this link: ${activationUrl}</p>
    `
  });

  try {
    const transporter = await verifyAndGetTransporter(cfg);
    const info = await transporter.sendMail({
      from: { name: cfg.senderName || 'Lead Management CRM', address: cfg.senderEmail },
      to: targetEmail,
      subject: 'Lead Management CRM — Activate Your Customer Account',
      text,
      html
    });

    logSmtpSuccess('sendCustomerInvitation', info, cfg, {
      reportType: 'Customer Invitation',
      recipientCount: 1,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: targetEmail
    });

    await EmailHistory.create({
      recipientUser: null,
      recipientName: customerDoc.customerName,
      recipientEmail: targetEmail,
      recipientRole: 'customer',
      reportType: 'Customer Invitation',
      attachmentType: 'None',
      deliveryStatus: 'Sent',
      scopeSummary: `Customer Portal Invitation (${customerDoc.customerName})`,
      sentBy
    });

    return {
      attempted: true,
      deliveryStatus: 'Sent',
      statusCode: 200,
      message: `Activation invitation sent to ${targetEmail}`
    };
  } catch (err) {
    const classified = logSmtpFailure('sendCustomerInvitation', err, cfg, {
      reportType: 'Customer Invitation',
      recipientCount: 1,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: targetEmail
    });

    await EmailHistory.create({
      recipientUser: null,
      recipientName: customerDoc.customerName,
      recipientEmail: targetEmail,
      recipientRole: 'customer',
      reportType: 'Customer Invitation',
      attachmentType: 'None',
      deliveryStatus: 'Failed',
      scopeSummary: `Customer Portal Invitation (${customerDoc.customerName})`,
      errorMessage: classified.message,
      sentBy
    });

    return {
      attempted: true,
      deliveryStatus: 'Failed',
      statusCode: classified.statusCode,
      message: classified.message
    };
  }
};

/**
 * Generates an RBAC-scoped report attachment for recipientUser and emails it via real SMTP.
 */
const sendReportEmail = async ({
  recipientUser,
  recipientEmail,
  reportType,
  fileFormat = 'PDF',
  startDate = '',
  endDate = '',
  customSubject = '',
  customMessage = '',
  sentBy = null,
  isScheduled = false,
  scheduleId = null,
  requestId = null,
  recipientCount = 1
}) => {
  const targetEmail = (recipientEmail || recipientUser?.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(targetEmail)) {
    const err = new Error(`Invalid recipient email address: ${targetEmail}`);
    err.statusCode = 400;
    throw err;
  }

  const recipientName = recipientUser ? recipientUser.name : 'Authorized Recipient';
  const recipientRole = recipientUser ? recipientUser.role : 'external';
  const resolvedRequestId = requestId || crypto.randomUUID();
  const attemptNumber = ++smtpAttemptSequence;

  // Generate attachment strictly matching recipientUser's RBAC clearance
  const attachment = await generateAttachmentForRecipient({
    recipientUser,
    reportType,
    fileFormat,
    startDate,
    endDate
  });

  const statsHtml = (attachment.payload.summaryStats || [])
    .map(
      (s) =>
        `<tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">${s.label}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${s.value}</td></tr>`
    )
    .join('');

  const html = renderHtmlShell({
    title: reportType,
    subtitle: `${attachment.payload.scopeSummary}  •  ${attachment.payload.dateRangeLabel}`,
    bodyHtml: `
      <p>Hello <strong>${recipientName}</strong>,</p>
      <p>${customMessage ? String(customMessage).replace(/</g, '&lt;') : `Please find attached your ${attachment.attachmentType} copy of the <strong>${reportType}</strong>.`}</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;background:#f8fafc;border:1px solid #e2e8f0;">
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Data Scope</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${attachment.payload.scopeSummary}</td></tr>
        <tr><td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #e2e8f0;">Records Included</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${attachment.payload.rows.length}</td></tr>
        ${statsHtml}
      </table>
      <p style="font-size:12px;color:#64748b;">Attached file: <strong>${attachment.filename}</strong></p>
    `
  });

  const cfg = await resolveSmtpConfig();

  try {
    const transporter = await verifyAndGetTransporter(cfg);
    const info = await transporter.sendMail({
      from: { name: cfg.senderName || 'Lead Management CRM', address: cfg.senderEmail },
      to: targetEmail,
      subject: customSubject || `Lead Management CRM — ${reportType} (${attachment.payload.dateRangeLabel})`,
      html,
      attachments: [
        {
          filename: attachment.filename,
          content: attachment.buffer,
          contentType: attachment.mimeType
        }
      ]
    });

    logSmtpSuccess('sendReportEmail', info, cfg, {
      reportType,
      recipientCount,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: targetEmail
    });

    const history = await EmailHistory.create({
      recipientUser: recipientUser ? recipientUser._id : null,
      recipientName,
      recipientEmail: targetEmail,
      recipientRole,
      reportType,
      attachmentType: attachment.attachmentType,
      deliveryStatus: 'Sent',
      scopeSummary: attachment.payload.scopeSummary,
      sentBy,
      isScheduled,
      scheduleId
    });

    return {
      deliveryStatus: 'Sent',
      history,
      filename: attachment.filename,
      scopeSummary: attachment.payload.scopeSummary
    };
  } catch (err) {
    const classified = logSmtpFailure('sendReportEmail', err, cfg, {
      reportType,
      recipientCount,
      requestId: resolvedRequestId,
      attemptNumber,
      recipientEmail: targetEmail
    });
    const history = await EmailHistory.create({
      recipientUser: recipientUser ? recipientUser._id : null,
      recipientName,
      recipientEmail: targetEmail,
      recipientRole,
      reportType,
      attachmentType: attachment.attachmentType,
      deliveryStatus: 'Failed',
      scopeSummary: attachment.payload.scopeSummary,
      errorMessage: classified.message,
      sentBy,
      isScheduled,
      scheduleId
    });

    return {
      deliveryStatus: 'Failed',
      error: classified.message,
      statusCode: classified.statusCode,
      history,
      filename: attachment.filename,
      scopeSummary: attachment.payload.scopeSummary
    };
  }
};

module.exports = {
  EMAIL_REGEX,
  normalizeSmtpPass,
  resolveSmtpConfig,
  collectConfigValidationErrors,
  validateSmtpConfig,
  getSafeEmailSettings,
  createTransporterFromConfig,
  classifySmtpError,
  sanitizeErrorMessage,
  sendTestEmail,
  sendUserInvitation,
  sendCustomerInvitation,
  sendReportEmail
};
