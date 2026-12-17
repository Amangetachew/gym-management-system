const { ApiError } = require('../utils/validate');

function notFound(req, res, next) {
  next(new ApiError(404, 'Not found'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message || 'Server error';
  if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join('. ');
  }
  if (err.code === 11000) {
    status = 409;
    message = 'Duplicate value: ' + Object.keys(err.keyValue || {}).join(', ');
  }
  if (err.code === 'EBADCSRFTOKEN') status = 403;
  if (status === 500) console.error(err);
  res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
