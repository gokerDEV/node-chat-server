const fs = require('fs').promises;
const path = require('path');
const logger = require('./logger');

const automatedMessagesPath = path.join(__dirname, 'automated-messages.json');

/**
 * Load automated messages from config file
 * @returns {Promise<string[]>} Array of automated message strings
 */
async function getAutomatedMessages() {
  try {
    const messagesData = await fs.readFile(automatedMessagesPath, 'utf8');
    const automatedMessages = JSON.parse(messagesData);
    
    if (!Array.isArray(automatedMessages) || automatedMessages.length === 0) {
      logger.warn('Automated messages config is empty or invalid, using fallback messages');
      return ['Hello! How are you?'];
    }
    
    return automatedMessages;
  } catch (error) {
    logger.error('Error loading automated messages config:', error);
    return ['Hello! How are you?'];
  }
}

module.exports = {
  getAutomatedMessages,
};


