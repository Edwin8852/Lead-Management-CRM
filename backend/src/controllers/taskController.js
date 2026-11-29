const { Task } = require('../models/Task');
const { Lead } = require('../models/Lead');
const { Customer } = require('../models/Customer');
const { User } = require('../models/User');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  getAuthorizedTeamIds,
  resolveAssignee,
  canAccessAssignedRecord,
  isUserInAuthorizedScope
} = require('../utils/assigneeHelper');
const { recordActivity } = require('../utils/activityLogger');

const POPULATE_TASK = [
  { path: 'assignedTo', select: 'name email userCode role isActive' },
  { path: 'assignedBy', select: 'name email userCode role' },
  { path: 'leadId', select: 'customerName companyName leadStatus' },
  { path: 'customerId', select: 'customerName companyName customerStatus' }
];

const canManageTask = async (caller, task, teamIds = undefined) => {
  if (!caller || !task) return false;
  if (caller.role === 'admin') return true;
  if (caller.role !== 'manager') return false;

  const resolvedTeamIds = teamIds !== undefined ? teamIds : await getAuthorizedTeamIds(caller);
  const idSet = new Set((resolvedTeamIds || []).map((id) => id.toString()));
  const assigneeId = task.assignedTo ? (task.assignedTo._id || task.assignedTo).toString() : null;
  const assignerId = task.assignedBy ? (task.assignedBy._id || task.assignedBy).toString() : null;
  const creatorId = task.createdBy ? (task.createdBy._id || task.createdBy).toString() : null;

  return Boolean(
    (assigneeId && idSet.has(assigneeId)) ||
      assignerId === caller._id.toString() ||
      creatorId === caller._id.toString()
  );
};

/**
 * Validate assignee strictly resolves to an active Sales Executive (or Manager for Admin)
 * inside the caller's authorized team scope.
 */
const resolveTaskAssignee = async (assignedTo, caller) => {
  const resolved = await resolveAssignee(assignedTo, caller);
  if (resolved.error) return resolved;

  if (resolved.model !== 'User') {
    return {
      error: {
        statusCode: 400,
        message: 'Task must be assigned to an active CRM User account',
        errors: [{ field: 'assignedTo', message: 'Valid CRM user account is required' }]
      }
    };
  }

  if (caller.role === 'manager' && resolved.doc.role !== 'sales_executive') {
    return {
      error: {
        statusCode: 400,
        message: 'Managers must assign tasks to a Sales Executive on their team',
        errors: [{ field: 'assignedTo', message: 'Select a Sales Executive' }]
      }
    };
  }

  return resolved;
};

/**
 * @desc    Manager / Admin: Create and assign a task to a Sales Executive
 * @route   POST /api/tasks
 * @access  Private (Admin & Manager Only)
 */
const createTask = async (req, res, next) => {
  try {
    const { title, description, priority, status, dueDate, assignedTo, leadId, customerId } = req.body;

    const resolved = await resolveTaskAssignee(assignedTo, req.user);
    if (resolved.error) {
      return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
    }

    if (leadId) {
      const lead = await Lead.findById(leadId).select('assignedSalesExecutive createdBy');
      if (!lead) return sendError(res, 404, `Lead not found with ID: ${leadId}`);
      if (!(await canAccessAssignedRecord(req.user, lead))) {
        return sendError(res, 403, 'Forbidden: Lead is outside your authorized scope');
      }
    }

    if (customerId) {
      const customer = await Customer.findById(customerId).select('assignedSalesExecutive createdBy');
      if (!customer) return sendError(res, 404, `Customer not found with ID: ${customerId}`);
      if (!(await canAccessAssignedRecord(req.user, customer))) {
        return sendError(res, 403, 'Forbidden: Customer is outside your authorized scope');
      }
    }

    const finalStatus = status || 'Pending';
    const task = await Task.create({
      title: title.trim(),
      description: description ? description.trim() : '',
      priority: priority || 'Medium',
      status: finalStatus,
      dueDate: dueDate ? new Date(dueDate) : null,
      assignedTo: resolved.id,
      assignedBy: req.user._id,
      leadId: leadId || null,
      customerId: customerId || null,
      completedAt: finalStatus === 'Completed' ? new Date() : null,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });

    await recordActivity({
      activityType: 'TASK_ASSIGNED',
      description: `Task '${task.title}' assigned to '${resolved.doc.name}'`,
      leadId: task.leadId,
      customerId: task.customerId,
      performedBy: req.user._id,
      metadata: {
        taskId: task._id,
        assignedTo: resolved.id,
        assignedToName: resolved.doc.name,
        assignedBy: req.user._id,
        priority: task.priority,
        status: task.status
      }
    });

    const populated = await Task.findById(task._id).populate(POPULATE_TASK).lean();
    return sendSuccess(res, 201, 'Task created and assigned successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    List tasks scoped strictly by authenticated user role
 * @route   GET /api/tasks
 * @access  Private (Admin, Manager, Sales Executive)
 */
const getTasks = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const { status, priority, assignedTo, search } = req.query;
    const filterParts = [];

    if (req.user.role === 'sales_executive') {
      if (assignedTo && assignedTo.trim() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: Sales executives can only view tasks assigned to themselves');
      }
      filterParts.push({ assignedTo: req.user._id });
    } else if (req.user.role === 'manager') {
      const teamIds = await getAuthorizedTeamIds(req.user);
      if (assignedTo && assignedTo.trim() !== '') {
        const allowed = await isUserInAuthorizedScope(req.user, assignedTo.trim(), teamIds);
        if (!allowed) {
          return sendError(res, 403, 'Forbidden: Requested user is outside your authorized team');
        }
        filterParts.push({ assignedTo: assignedTo.trim() });
      } else {
        filterParts.push({
          $or: [
            { assignedTo: { $in: teamIds } },
            { assignedBy: req.user._id },
            { createdBy: req.user._id }
          ]
        });
      }
    } else if (assignedTo && assignedTo.trim() !== '') {
      filterParts.push({ assignedTo: assignedTo.trim() });
    }

    if (status && status.trim() !== '') {
      filterParts.push({ status: status.trim() });
    }

    if (priority && priority.trim() !== '') {
      filterParts.push({ priority: priority.trim() });
    }

    if (search && search.trim() !== '') {
      const regex = new RegExp(search.trim(), 'i');
      filterParts.push({ $or: [{ title: regex }, { description: regex }] });
    }

    const filter =
      filterParts.length === 0 ? {} : filterParts.length === 1 ? filterParts[0] : { $and: filterParts };

    const [tasks, totalCount] = await Promise.all([
      Task.find(filter)
        .populate(POPULATE_TASK)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Task.countDocuments(filter)
    ]);

    const totalPages = Math.ceil(totalCount / limit) || 1;
    return sendSuccess(res, 200, 'Tasks retrieved successfully', tasks, {
      totalRecords: totalCount,
      currentPage: page,
      totalPages,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single Task details
 * @route   GET /api/tasks/:id
 * @access  Private (Admin, Manager, Assigned Sales Executive)
 */
const getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id).populate(POPULATE_TASK).lean();
    if (!task) {
      return sendError(res, 404, `Task not found with ID: ${req.params.id}`);
    }

    if (req.user.role === 'sales_executive') {
      const assigneeId = task.assignedTo ? (task.assignedTo._id || task.assignedTo).toString() : null;
      if (assigneeId !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: You can only access tasks assigned to you');
      }
    } else if (!(await canManageTask(req.user, task))) {
      return sendError(res, 403, 'Forbidden: Task is outside your authorized team');
    }

    return sendSuccess(res, 200, 'Task retrieved successfully', task);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update task details / assignment
 * @route   PUT /api/tasks/:id
 * @access  Private (Admin & Manager Only)
 */
const updateTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return sendError(res, 404, `Task not found with ID: ${req.params.id}`);
    }

    if (!(await canManageTask(req.user, task))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to modify this task');
    }

    const { title, description, priority, status, dueDate, assignedTo } = req.body;

    if (assignedTo !== undefined && assignedTo.toString() !== task.assignedTo.toString()) {
      const resolved = await resolveTaskAssignee(assignedTo, req.user);
      if (resolved.error) {
        return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
      }
      task.assignedTo = resolved.id;
      task.assignedBy = req.user._id;
    }

    if (title !== undefined) task.title = title.trim();
    if (description !== undefined) task.description = description ? description.trim() : '';
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate ? new Date(dueDate) : null;
    if (status !== undefined) {
      task.status = status;
      task.completedAt = status === 'Completed' ? new Date() : null;
    }
    task.updatedBy = req.user._id;

    await task.save();

    await recordActivity({
      activityType: 'TASK_UPDATED',
      description: `Task '${task.title}' updated (${task.status})`,
      leadId: task.leadId,
      customerId: task.customerId,
      performedBy: req.user._id,
      metadata: {
        taskId: task._id,
        assignedTo: task.assignedTo,
        status: task.status
      }
    });

    const populated = await Task.findById(task._id).populate(POPULATE_TASK).lean();
    return sendSuccess(res, 200, 'Task updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Assign or reassign a Task to a Sales Executive
 * @route   PATCH /api/tasks/:id/assign
 * @access  Private (Admin & Manager Only)
 */
const assignTask = async (req, res, next) => {
  try {
    const { assignedTo } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return sendError(res, 404, `Task not found with ID: ${req.params.id}`);
    }

    if (!(await canManageTask(req.user, task))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to reassign this task');
    }

    const resolved = await resolveTaskAssignee(assignedTo, req.user);
    if (resolved.error) {
      return sendError(res, resolved.error.statusCode, resolved.error.message, resolved.error.errors);
    }

    const previousAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    task.assignedTo = resolved.id;
    task.assignedBy = req.user._id;
    task.updatedBy = req.user._id;
    await task.save();

    await recordActivity({
      activityType: 'TASK_ASSIGNED',
      description: `Task '${task.title}' assigned to '${resolved.doc.name}'`,
      leadId: task.leadId,
      customerId: task.customerId,
      performedBy: req.user._id,
      metadata: {
        taskId: task._id,
        previousAssignee,
        assignedTo: resolved.id,
        assignedToName: resolved.doc.name
      }
    });

    const populated = await Task.findById(task._id).populate(POPULATE_TASK).lean();
    return sendSuccess(res, 200, 'Task assigned successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update Task Status (Permitted for assigned Sales Executive, Manager, Admin)
 * @route   PATCH /api/tasks/:id/status
 * @access  Private
 */
const updateTaskStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      return sendError(res, 404, `Task not found with ID: ${req.params.id}`);
    }

    if (req.user.role === 'sales_executive') {
      if (!task.assignedTo || task.assignedTo.toString() !== req.user._id.toString()) {
        return sendError(res, 403, 'Forbidden: You can only update status for tasks assigned to you');
      }
    } else if (!(await canManageTask(req.user, task))) {
      return sendError(res, 403, 'Forbidden: Task is outside your authorized scope');
    }

    const previousStatus = task.status;
    task.status = status;
    task.completedAt = status === 'Completed' ? new Date() : null;
    task.updatedBy = req.user._id;
    await task.save();

    if (previousStatus !== status) {
      await recordActivity({
        activityType: 'TASK_STATUS_CHANGED',
        description: `Task '${task.title}' status changed from '${previousStatus}' to '${status}'`,
        leadId: task.leadId,
        customerId: task.customerId,
        performedBy: req.user._id,
        metadata: {
          taskId: task._id,
          assignedTo: task.assignedTo,
          from: previousStatus,
          to: status
        }
      });
    }

    const populated = await Task.findById(task._id).populate(POPULATE_TASK).lean();
    return sendSuccess(res, 200, 'Task status updated successfully', populated);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a Task
 * @route   DELETE /api/tasks/:id
 * @access  Private (Admin & Manager Only)
 */
const deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return sendError(res, 404, `Task not found with ID: ${req.params.id}`);
    }

    if (!(await canManageTask(req.user, task))) {
      return sendError(res, 403, 'Forbidden: You do not have permission to delete this task');
    }

    await Task.findByIdAndDelete(task._id);

    await recordActivity({
      activityType: 'TASK_DELETED',
      description: `Task '${task.title}' deleted`,
      leadId: task.leadId,
      customerId: task.customerId,
      performedBy: req.user._id,
      metadata: {
        deletedTaskId: task._id,
        assignedTo: task.assignedTo
      }
    });

    return sendSuccess(res, 200, 'Task deleted successfully', { deletedTaskId: req.params.id });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  assignTask,
  updateTaskStatus,
  deleteTask
};
