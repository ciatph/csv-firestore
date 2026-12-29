const assert = require('node:assert/strict')
const test = require('node:test')
const { FirestoreData } = require('../index')

function fakeFirestore (existing = 0, failAt = -1) {
  const commits = []
  const collection = {
    doc: () => ({}),
    offset: () => collection,
    limit: size => ({ get: () => collection.get(size) }),
    async get (limit = existing) {
      const size = Math.min(existing, limit)
      return { size, docs: Array.from({ length: size }, () => ({ ref: {} })) }
    }
  }
  const db = {
    collection: () => collection,
    batch () {
      const sets = []
      let deletes = 0
      return {
        set (ref, item) { sets.push(item) },
        delete () { deletes++ },
        async commit () {
          commits.push({ sets, deletes })
          if (commits.length === failAt) throw new Error('commit failed')
          existing -= deletes
        }
      }
    }
  }
  const firestore = Object.create(FirestoreData.prototype, { db: { value: db } })
  return { firestore, commits }
}

for (const [count, sizes] of [[0, []], [1, [1]], [500, [500]], [501, [500, 1]], [1000, [500, 500]], [1001, [500, 500, 1]]]) {
  test(`append ${count} rows in batches of at most 500`, async () => {
    const { firestore, commits } = fakeFirestore(1)
    const rows = Array.from({ length: count }, (_, id) => ({ id }))
    await firestore.uploadToCollection('items', rows, false)
    assert.deepEqual(commits.map(batch => batch.sets.length), sizes)
    assert.deepEqual(commits.flatMap(batch => batch.sets), rows)
  })
}

test('overwrite deletes existing documents in batches before writing', async () => {
  const { firestore, commits } = fakeFirestore(501)
  await firestore.uploadToCollection('items', [{ id: 1 }])
  assert.deepEqual(commits.map(batch => [batch.deletes, batch.sets.length]), [[500, 0], [1, 0], [0, 1]])
})

test('a failed commit stops the remaining batches', async () => {
  const { firestore, commits } = fakeFirestore(0, 2)
  const rows = Array.from({ length: 1001 }, (_, id) => ({ id }))
  await assert.rejects(firestore.uploadToCollection('items', rows, false), /commit failed/)
  assert.equal(commits.length, 2)
})

test('a failed deletion rejects the upload before any new rows are written', async () => {
  const { firestore, commits } = fakeFirestore(501, 1)
  await assert.rejects(firestore.uploadToCollection('items', [{ id: 1 }]), /commit failed/)
  assert.deepEqual(commits, [{ deletes: 500, sets: [] }])
})
