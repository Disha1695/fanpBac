export const createSuccess = (message, data, statusCode = 200) => {
  return {
    success: true,
    statusCode,
    message,
    data,
  };
};

export const createError = (message, errorType = "SERVER_ERROR", statusCode = 500) => {
  return {
    success: false,
    statusCode,
    error: errorType,
    message,
  };
};

export const ResponseHelpers = {
  ok: (data, message = "Success") => createSuccess(message, data, 200),
  created: (data, message = "Created successfully") => createSuccess(message, data, 201),
  badRequest: (message = "Bad request") => createError(message, "BAD_REQUEST", 400),
  unauthorized: (message = "Unauthorized") => createError(message, "UNAUTHORIZED", 401),
  expire: (message = "Token Expired") => createError(message, "TOKEN EXPIRED", 401),
  forbidden: (message = "Forbidden") => createError(message, "FORBIDDEN", 403),
  notFound: (message = "Not found") => createError(message, "NOT_FOUND", 404),
  serverError: (message = "Internal server error") => createError(message, "SERVER_ERROR", 500),
  customError: (message, errorType, statusCode) => createError(message, errorType, statusCode),
};