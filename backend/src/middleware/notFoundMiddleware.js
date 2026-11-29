const { sendError } = require('../utils/responseHandler');

/**
 * 404 Not Found Middleware
 * Intercepts unhandled routes and returns a standardized 404 response.
 */
const notFoundHandler = (req, res, next) => {
  return sendError(res, 404, `Resource not found: ${req.method} ${req.originalUrl}`);
};

module.exports = notFoundHandler;
