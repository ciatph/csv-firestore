const FirebaseDB = require('../firebasedb')
const BATCH_SIZE = 500

/**
 * A wrapper around firebase-admin for bulk delete and write data operations to specified Firestore collections.
 * Initializes and keeps a `firestore` and `admin` Singleton reference from firebase-admin for data access.
 * Uses firebase-admin v13.1.0.
 * Requires a privileged environment to run using the project's
 *    service account JSON credentials (see .env file)
 */
class FirestoreData extends FirebaseDB {
  /**
   * Delete a firestore collection including all its documents
   * @param {String} collectionName - firestore collection name
   */
  async deleteCollection (collectionName) {
    const query = this.db.collection(collectionName).limit(BATCH_SIZE)
    await this.deleteQueryBatch(query)
  }

  /**
   * Delete matching documents until the query returns no more results.
   * @param query - firestore collection query object
   * @param {Function} [resolve] - optional completion callback
   */
  async deleteQueryBatch (query, resolve) {
    let snapshot = await query.get()
    while (snapshot.size > 0) {
      const batch = this.db.batch()
      snapshot.docs.forEach((doc) => {
        batch.delete(doc.ref)
      })
      await batch.commit()
      snapshot = await query.get()
    }
    resolve?.()
  }

  /**
   * Upload data to a firestore collection
   * @param {String} collectionName - firestore collection name
   * @param {Object[]} data - Array of objects (1 level only)
   * @param {Boolean} overwrite - delete all documents in the collection before uploading data
   */
  async uploadToCollection (collectionName, data, overwrite = true) {
    if (overwrite) {
      await this.deleteCollection(collectionName)
    }

    const collection = this.db.collection(collectionName)
    for (let start = 0; start < data.length; start += BATCH_SIZE) {
      const batch = this.db.batch()
      data.slice(start, start + BATCH_SIZE).forEach((item) => {
        batch.set(collection.doc(), item)
      })
      await batch.commit()
    }
  }

  /**
   * Check if a field name exists in a Firestore document
   * @param {String} collectionName - firestore collection name
   * @param {String} fieldName - field name in the firestore collection's document
   * @returns {Boolean} true|false
   */
  async fieldNameExists (collectionName, fieldName) {
    const collectionRef = this.db.collection(collectionName)
    const query = collectionRef.orderBy(fieldName).limit(1)

    try {
      const snapshot = await query.get()
      return (snapshot.docs.length === 1)
    } catch (err) {
      throw new Error(err.message, { cause: err })
    }
  }
}

module.exports = FirestoreData
