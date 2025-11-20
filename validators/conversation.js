const Joi = require('joi');
const mongoose = require('mongoose');
const sanitizeHtml = require('sanitize-html');

const sanitizeHtmlString = (value) => {
  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });
};

const createConversationSchema = Joi.object({
  body: Joi.object({
    userId: Joi.string()
      .custom((value, helpers) => {
        if (!mongoose.Types.ObjectId.isValid(value)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required()
      .messages({
        'any.invalid': 'Invalid user ID format',
        'any.required': 'User ID is required',
      }),
  }),
});

const getMessagesSchema = Joi.object({
  params: Joi.object({
    id: Joi.string()
      .custom((value, helpers) => {
        if (!mongoose.Types.ObjectId.isValid(value)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required()
      .messages({
        'any.invalid': 'Invalid conversation ID format',
      }),
  }),
  query: Joi.object({
    cursor: Joi.string().optional(),
    limit: Joi.number().integer().min(1).max(100).optional(),
  }),
});

const searchMessagesSchema = Joi.object({
  params: Joi.object({
    id: Joi.string()
      .custom((value, helpers) => {
        if (!mongoose.Types.ObjectId.isValid(value)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required(),
  }),
  query: Joi.object({
    q: Joi.string()
      .trim()
      .min(1)
      .custom((value, helpers) => {
        return sanitizeHtmlString(value);
      })
      .required(),
    cursor: Joi.string().optional(),
    limit: Joi.number().integer().min(1).max(100).optional(),
  }),
});

const getMessageContextSchema = Joi.object({
  params: Joi.object({
    id: Joi.string()
      .custom((value, helpers) => {
        if (!mongoose.Types.ObjectId.isValid(value)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required()
      .messages({
        'any.invalid': 'Invalid conversation ID format',
      }),
  }),
  query: Joi.object({
    messageId: Joi.string()
      .custom((value, helpers) => {
        if (!mongoose.Types.ObjectId.isValid(value)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required()
      .messages({
        'any.invalid': 'Invalid message ID format',
        'any.required': 'Message ID is required',
      }),
    limit: Joi.number().integer().min(1).max(100).optional(),
  }),
});

module.exports = {
  createConversationSchema,
  getMessagesSchema,
  searchMessagesSchema,
  getMessageContextSchema,
};

