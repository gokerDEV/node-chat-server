const Joi = require('joi');
const sanitizeHtml = require('sanitize-html');

const sanitizeHtmlString = (value) => {
  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });
};

const registerSchema = Joi.object({
  body: Joi.object({
    username: Joi.string()
      .trim()
      .min(3)
      .max(30)
      .pattern(/^[a-zA-Z0-9_-]+$/)
      .custom((value, helpers) => {
        return sanitizeHtmlString(value);
      })
      .required()
      .messages({
        'string.pattern.base': 'Username must contain only letters, numbers, underscores, and hyphens',
        'string.min': 'Username must be at least 3 characters long',
        'string.max': 'Username must be at most 30 characters long',
        'any.required': 'Username is required',
      }),
    email: Joi.string().email().trim().lowercase().required(),
    password: Joi.string()
      .min(8)
      .pattern(/[a-z]/)
      .pattern(/[A-Z]/)
      .pattern(/[0-9]/)
      .pattern(/[^a-zA-Z0-9]/)
      .required()
      .messages({
        'string.min': 'Password must be at least 8 characters long',
        'string.pattern.base': 'Password must contain at least one lowercase letter, one uppercase letter, one number, and one symbol',
        'any.required': 'Password is required',
      }),
  }),
});

const loginSchema = Joi.object({
  body: Joi.object({
    email: Joi.string().email().trim().lowercase().required(),
    password: Joi.string().required(),
  }),
});

const refreshSchema = Joi.object({
  body: Joi.object({
    refreshToken: Joi.string().required(),
  }),
});

const logoutSchema = Joi.object({
  body: Joi.object({
    refreshToken: Joi.string().required(),
  }),
});

const updateProfileSchema = Joi.object({
  body: Joi.object({
    username: Joi.string()
      .trim()
      .min(3)
      .max(30)
      .pattern(/^[a-zA-Z0-9_-]+$/)
      .custom((value, helpers) => {
        return sanitizeHtmlString(value);
      })
      .optional()
      .messages({
        'string.pattern.base': 'Username must contain only letters, numbers, underscores, and hyphens',
        'string.min': 'Username must be at least 3 characters long',
        'string.max': 'Username must be at most 30 characters long',
      }),
    email: Joi.string().email().trim().lowercase().optional(),
  }),
});

module.exports = {
  registerSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
  updateProfileSchema,
};

