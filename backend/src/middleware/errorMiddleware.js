const { sendError } = require('../utils/responseHandler');

/**
 * Centralized Error Handling Middleware
 * Captures all synchronous and asynchronous errors forwarded via next(err).
 * Normalizes MongoDB, Mongoose, and validation errors into consistent API responses.
 */
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors || null;

  // Mongoose CastError (e.g. invalid MongoDB ObjectId format)
  if (err.name === 'CastError' && err.kind === 'ObjectId') {
    statusCode = 400;
    message = `Invalid ID format for field '${err.path}': ${err.value}`;
    errors = [{ field: err.path, message: `Invalid ObjectId format` }];
  }

  // Mongoose Validation Error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map(val => ({
      field: val.path,
      message: val.message
    }));
  }

  // MongoDB Duplicate Key Error (E11000)
  if (err.code === 11000) {
    statusCode = 409;
    if (err.keyPattern && err.keyPattern.role) {
      message = 'An administrator account already exists. Only one ADMIN is permitted in the system.';
      errors = [{ field: 'role', message: 'Only one ADMIN account is permitted in the entire system' }];
    } else {
      const duplicatedField = Object.keys(err.keyValue || {})[0] || 'field';
      const duplicatedValue = err.keyValue ? err.keyValue[duplicatedField] : '';
      message = `Duplicate field value entered: ${duplicatedField} '${duplicatedValue}' already exists`;
      errors = [{ field: duplicatedField, message: `${duplicatedField} must be unique` }];
    }
  }

  // Express JSON Parsing syntax error
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON body in request';
  }

  // In development, log the error stack for debugging
  if (process.env.NODE_ENV === 'development') {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  return sendError(res, statusCode, message, errors);
};

module.exports = errorHandler;
