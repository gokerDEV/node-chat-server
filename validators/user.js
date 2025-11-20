const Joi = require('joi');

const getMessageSettingsSchema = Joi.object({
  // No validation needed, just authentication
});

const updateMessageSettingsSchema = Joi.object({
  body: Joi.object({
    messageSettings: Joi.object({
      classNames: Joi.string().optional().allow(''),
    }).optional(),
  }),
});

module.exports = {
  getMessageSettingsSchema,
  updateMessageSettingsSchema,
};

