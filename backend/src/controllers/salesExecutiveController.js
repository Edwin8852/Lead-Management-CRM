const SalesExecutive = require('../models/SalesExecutive');
const { Lead } = require('../models/Lead');
const { sendSuccess, sendError } = require('../utils/responseHandler');

/**
 * @desc    Create a new Sales Executive
 * @route   POST /api/sales-executives
 * @access  Public
 */
const createSalesExecutive = async (req, res, next) => {
  try {
    const { name, email, phoneNumber, designation, isActive } = req.body;

    // Check if email already exists
    const existingExecutive = await SalesExecutive.findOne({ email });
    if (existingExecutive) {
      return sendError(res, 409, `Sales executive with email '${email}' already exists`, [
        { field: 'email', message: 'Email must be unique' }
      ]);
    }

    const executive = await SalesExecutive.create({
      name,
      email,
      phoneNumber,
      designation,
      isActive: isActive !== undefined ? isActive : true
    });

    return sendSuccess(res, 201, 'Sales executive created successfully', executive);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all Sales Executives with search, filter & assigned leads count
 * @route   GET /api/sales-executives
 * @access  Public
 */
const getSalesExecutives = async (req, res, next) => {
  try {
    const { search, isActive } = req.query;

    const matchQuery = {};

    // Search by name or email
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      matchQuery.$or = [{ name: searchRegex }, { email: searchRegex }];
    }

    // Filter active/inactive
    if (isActive !== undefined) {
      matchQuery.isActive = isActive === 'true';
    }

    // Aggregation pipeline to include assigned leads count
    const executives = await SalesExecutive.aggregate([
      { $match: matchQuery },
      {
        $lookup: {
          from: 'leads',
          localField: '_id',
          foreignField: 'assignedSalesExecutive',
          as: 'assignedLeads'
        }
      },
      {
        $project: {
          name: 1,
          email: 1,
          phoneNumber: 1,
          designation: 1,
          isActive: 1,
          createdAt: 1,
          updatedAt: 1,
          assignedLeadsCount: { $size: '$assignedLeads' }
        }
      },
      { $sort: { createdAt: -1 } }
    ]);

    return sendSuccess(res, 200, 'Sales executives retrieved successfully', executives);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single Sales Executive by ID
 * @route   GET /api/sales-executives/:id
 * @access  Public
 */
const getSalesExecutiveById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const executive = await SalesExecutive.findById(id);
    if (!executive) {
      return sendError(res, 404, `Sales executive not found with ID: ${id}`);
    }

    // Get count of assigned leads
    const assignedLeadsCount = await Lead.countDocuments({ assignedSalesExecutive: id });

    return sendSuccess(res, 200, 'Sales executive retrieved successfully', {
      ...executive.toObject(),
      assignedLeadsCount
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a Sales Executive
 * @route   PUT /api/sales-executives/:id
 * @access  Public
 */
const updateSalesExecutive = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, phoneNumber, designation, isActive } = req.body;

    const executive = await SalesExecutive.findById(id);
    if (!executive) {
      return sendError(res, 404, `Sales executive not found with ID: ${id}`);
    }

    // If changing email, check for uniqueness
    if (email && email !== executive.email) {
      const emailExists = await SalesExecutive.findOne({ email });
      if (emailExists) {
        return sendError(res, 409, `Sales executive with email '${email}' already exists`, [
          { field: 'email', message: 'Email must be unique' }
        ]);
      }
      executive.email = email;
    }

    if (name !== undefined) executive.name = name;
    if (phoneNumber !== undefined) executive.phoneNumber = phoneNumber;
    if (designation !== undefined) executive.designation = designation;
    if (isActive !== undefined) executive.isActive = isActive;

    const updatedExecutive = await executive.save();

    return sendSuccess(res, 200, 'Sales executive updated successfully', updatedExecutive);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete or deactivate a Sales Executive
 * @route   DELETE /api/sales-executives/:id
 * @access  Public
 */
const deleteSalesExecutive = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { deactivate } = req.query;

    const executive = await SalesExecutive.findById(id);
    if (!executive) {
      return sendError(res, 404, `Sales executive not found with ID: ${id}`);
    }

    // Count assigned leads
    const assignedLeadsCount = await Lead.countDocuments({ assignedSalesExecutive: id });

    // If deactivation requested explicitly via query param
    if (deactivate === 'true') {
      executive.isActive = false;
      await executive.save();
      return sendSuccess(res, 200, 'Sales executive deactivated successfully', {
        executive,
        assignedLeadsCount
      });
    }

    // Prevent hard deletion if leads are assigned to avoid orphaned references
    if (assignedLeadsCount > 0) {
      return sendError(
        res,
        400,
        `Cannot delete sales executive: ${assignedLeadsCount} lead(s) are currently assigned to this executive. Reassign the leads or deactivate the executive instead using ?deactivate=true.`,
        [
          {
            field: 'assignedSalesExecutive',
            message: `Executive has ${assignedLeadsCount} assigned lead(s)`
          }
        ]
      );
    }

    // If no leads assigned, hard deletion is safe
    await SalesExecutive.findByIdAndDelete(id);

    return sendSuccess(res, 200, 'Sales executive deleted successfully', {
      deletedId: id
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSalesExecutive,
  getSalesExecutives,
  getSalesExecutiveById,
  updateSalesExecutive,
  deleteSalesExecutive
};
