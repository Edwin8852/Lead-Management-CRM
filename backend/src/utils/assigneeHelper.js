const mongoose = require('mongoose');
const { User } = require('../models/User');
const SalesExecutive = require('../models/SalesExecutive');

/**
 * Returns authorized team user ObjectIds for scoping queries:
 * - admin: null (organization-wide unrestricted access)
 * - manager: [manager._id, ...salesExecutives assigned to managerId]
 * - sales_executive: [user._id]
 */
const getAuthorizedTeamIds = async (user) => {
  if (!user) return [];
  if (user.role === 'admin') return null;
  if (user.role === 'sales_executive') return [user._id];

  if (user.role === 'manager') {
    const teamExecIds = await User.find({
      role: 'sales_executive',
      managerId: user._id
    }).distinct('_id');

    return [user._id, ...teamExecIds];
  }

  return [user._id];
};

/**
 * Builds a MongoDB query filter matching Lead / Customer records belonging to a user's scope:
 * - Records assigned to any member of teamIds
 * - Unassigned records created by any member of teamIds
 */
const buildTeamRecordFilter = (teamIds) => {
  if (teamIds === null) return {};
  return {
    $or: [
      { assignedSalesExecutive: { $in: teamIds } },
      { assignedSalesExecutive: null, createdBy: { $in: teamIds } }
    ]
  };
};

/**
 * Checks whether an authenticated user (and optional pre-fetched teamIds) is authorized
 * to access a manager/team-scoped Lead or Customer record.
 */
const canAccessAssignedRecord = async (user, record, teamIds = undefined) => {
  if (!user || !record) return false;
  if (user.role === 'admin') return true;

  const assigneeId = record.assignedSalesExecutive
    ? (record.assignedSalesExecutive._id || record.assignedSalesExecutive).toString()
    : null;
  const creatorId = record.createdBy ? (record.createdBy._id || record.createdBy).toString() : null;

  if (user.role === 'sales_executive') {
    return assigneeId === user._id.toString();
  }

  if (user.role === 'manager') {
    const resolvedTeamIds = teamIds !== undefined ? teamIds : await getAuthorizedTeamIds(user);
    const idSet = new Set((resolvedTeamIds || []).map((id) => id.toString()));
    if (assigneeId) {
      return idSet.has(assigneeId);
    }
    return Boolean(creatorId && idSet.has(creatorId));
  }

  return false;
};

/**
 * Validates whether a requested executive ObjectId is inside the caller's authorized scope.
 */
const isUserInAuthorizedScope = async (caller, targetUserId, teamIds = undefined) => {
  if (!caller || !targetUserId) return false;
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) return false;
  if (caller.role === 'admin') return true;
  if (caller.role === 'sales_executive') return targetUserId.toString() === caller._id.toString();
  if (caller.role === 'manager') {
    const resolvedTeamIds = teamIds !== undefined ? teamIds : await getAuthorizedTeamIds(caller);
    return resolvedTeamIds.some((id) => id.toString() === targetUserId.toString());
  }
  return false;
};

/**
 * Resolves and validates an assigned sales executive / manager ID against User and SalesExecutive collections.
 * When currentUser is a Manager, restricts assignment strictly to members of their own authorized team.
 */
const resolveAssignee = async (assigneeId, currentUser = null) => {
  if (!assigneeId) {
    return { id: null, model: 'User', doc: null };
  }

  const user = await User.findById(assigneeId).select('name email role userCode managerId isActive');
  if (user) {
    if (!user.isActive) {
      return {
        error: {
          statusCode: 400,
          message: `Cannot assign to inactive user '${user.name}'`,
          errors: [{ field: 'assignedSalesExecutive', message: 'Assigned user is inactive' }]
        }
      };
    }

    if (!['manager', 'sales_executive'].includes(user.role)) {
      return {
        error: {
          statusCode: 400,
          message: `Cannot assign to user with role '${user.role}'. Only manager or sales_executive accounts can be assigned.`,
          errors: [{ field: 'assignedSalesExecutive', message: 'Assignee must be a manager or sales_executive' }]
        }
      };
    }

    if (currentUser && currentUser.role === 'manager') {
      const isSelf = user._id.toString() === currentUser._id.toString();
      const isMyTeamRep =
        user.role === 'sales_executive' &&
        user.managerId &&
        user.managerId.toString() === currentUser._id.toString();
      if (!isSelf && !isMyTeamRep) {
        return {
          error: {
            statusCode: 403,
            message: 'Forbidden: Managers can only assign records to themselves or their own sales team members',
            errors: [{ field: 'assignedSalesExecutive', message: 'Target user is outside your authorized team' }]
          }
        };
      }
    }

    return { id: user._id, model: 'User', doc: user };
  }

  if (currentUser && currentUser.role === 'manager') {
    return {
      error: {
        statusCode: 403,
        message: 'Forbidden: Target assignee is not part of your authorized team',
        errors: [{ field: 'assignedSalesExecutive', message: 'Target user is outside your authorized team' }]
      }
    };
  }

  const executive = await SalesExecutive.findById(assigneeId).select('name email designation isActive');
  if (executive) {
    if (!executive.isActive) {
      return {
        error: {
          statusCode: 400,
          message: `Cannot assign to inactive sales executive '${executive.name}'`,
          errors: [{ field: 'assignedSalesExecutive', message: 'Assigned sales executive is inactive' }]
        }
      };
    }

    return { id: executive._id, model: 'SalesExecutive', doc: executive };
  }

  return {
    error: {
      statusCode: 400,
      message: `Assigned user or sales executive with ID '${assigneeId}' not found`,
      errors: [{ field: 'assignedSalesExecutive', message: 'Assigned user does not exist' }]
    }
  };
};

module.exports = {
  getAuthorizedTeamIds,
  buildTeamRecordFilter,
  canAccessAssignedRecord,
  isUserInAuthorizedScope,
  resolveAssignee
};
