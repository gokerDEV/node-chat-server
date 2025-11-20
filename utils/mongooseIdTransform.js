/**
 * Mongoose plugin that transforms _id to id
 * Adds a virtual 'id' field that returns _id as a string
 * Removes _id from JSON output and includes id instead
 */
function mongooseIdTransformPlugin(schema) {
  // Add virtual 'id' field
  schema.virtual('id').get(function() {
    return this._id ? this._id.toString() : undefined;
  });

  // Configure toJSON transform
  schema.set('toJSON', {
    virtuals: true,
    transform: function(doc, ret) {
      // Remove _id from output
      delete ret._id;
      // Ensure id is included (virtuals: true should handle this, but being explicit)
      if (doc._id) {
        ret.id = doc._id.toString();
      }
      // Remove __v version key
      delete ret.__v;
      return ret;
    }
  });

  // Configure toObject transform (for consistency)
  schema.set('toObject', {
    virtuals: true,
    transform: function(doc, ret) {
      delete ret._id;
      if (doc._id) {
        ret.id = doc._id.toString();
      }
      delete ret.__v;
      return ret;
    }
  });
}

module.exports = mongooseIdTransformPlugin;

