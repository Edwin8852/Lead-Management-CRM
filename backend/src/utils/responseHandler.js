/**
 * Standard API Response Utility
 * Provides uniform success and error JSON response structures across all endpoints.
 */

const sendSuccess = (res, statusCode = 200, message = 'Success', data = {}, meta = null) => {
  const response = {
    success: true,
    message,
    data
  };

  if (meta !== null) {
    response.meta = meta;
  }

  return res.status(statusCode).json(response);
};

const sendError = (res, statusCode = 500, message = 'Internal Server Error', errors = null) => {
  const response = {
    success: false,
    message
  };

  if (errors !== null) {
    response.errors = errors;
  }

  return res.status(statusCode).json(response);
};

module.exports = {
  sendSuccess,
  sendError
};
