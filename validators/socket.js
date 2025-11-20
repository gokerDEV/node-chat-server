/**
 * Socket.IO event payload validation schemas.
 * These schemas validate payloads that match the types defined in asyncapi.yaml.
 * Generated types are available in ../types/asyncapi-types/
 */
const Joi = require('joi');
const mongoose = require('mongoose');
const sanitizeHtml = require('sanitize-html');

const sanitizeHtmlString = (value) => {
  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
  });
};

// Reusable ObjectId validation for conversation IDs
const conversationIdValidation = Joi.string()
  .custom((value, helpers) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return helpers.error('any.invalid');
    }
    return value;
  })
  .required()
  .messages({
    'any.invalid': 'Invalid conversation ID format',
    'any.required': 'Conversation ID is required',
  });

const joinRoomSchema = Joi.object({
  conversationId: conversationIdValidation,
});

const sendMessageSchema = Joi.object({
  conversationId: conversationIdValidation,
  content: Joi.string()
    .trim()
    .min(1)
    .custom((value, helpers) => {
      return sanitizeHtmlString(value);
    })
    .required()
    .messages({
      'string.empty': 'Message content cannot be empty',
      'any.required': 'Message content is required',
    }),
});

const typingSchema = Joi.object({
  conversationId: conversationIdValidation,
  isTyping: Joi.boolean().required().messages({
    'any.required': 'isTyping is required',
  }),
});

const readMessageSchema = Joi.object({
  conversationId: conversationIdValidation,
});

module.exports = {
  joinRoomSchema,
  sendMessageSchema,
  typingSchema,
  readMessageSchema,
};

