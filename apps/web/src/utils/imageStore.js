/**
 * 写作台图片的本地存储（IndexedDB）。图片按文章记录 id 分组保存，刷新页面后仍然可用。
 * 浏览器不支持或拒绝访问 IndexedDB 时（例如部分隐私模式），所有操作都会静默失败，
 * 图片退回到只在当前页面内存中暂存，写作台照常可用。
 *
 * 每条数据：{ id, recordId, kind: 'body' | 'cover', name, blob, addedAt }
 */
const DB_NAME = 'jwz-studio'
const STORE = 'images'

let opening = null
let warned = false

function openDatabase() {
  opening ||= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') throw new Error('当前浏览器不支持 IndexedDB')
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('recordId', 'recordId')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('IndexedDB 被其他页面占用'))
  }).catch(error => {
    opening = null
    throw error
  })
  return opening
}

/** 在一个事务里执行 work，事务完成后返回 work 的结果；出错时返回 fallback。 */
async function withStore(mode, work, fallback) {
  try {
    const db = await openDatabase()
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      let result = fallback
      transaction.oncomplete = () => resolve(result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
      work(transaction.objectStore(STORE), value => (result = value))
    })
  } catch (error) {
    if (!warned) console.warn('写作台图片无法保存到本地，刷新页面后需要重新添加：', error)
    warned = true
    return fallback
  }
}

/** 遍历 source 中（可用 query 限定范围）满足条件的记录并删除。 */
function deleteWhere(source, query, predicate = () => true) {
  source.openCursor(query).onsuccess = event => {
    const cursor = event.target.result
    if (!cursor) return
    if (predicate(cursor.value)) cursor.delete()
    cursor.continue()
  }
}

export const loadImages = recordId =>
  withStore(
    'readonly',
    (store, done) => {
      store.index('recordId').getAll(recordId).onsuccess = event => done(event.target.result)
    },
    []
  )

export const saveImage = entry => withStore('readwrite', store => store.put(entry))

export const deleteImage = id => withStore('readwrite', store => store.delete(id))

export const deleteImagesOf = recordId =>
  withStore('readwrite', store => deleteWhere(store.index('recordId'), recordId))

/** 文章记录换了 id（写作台新建的文章并入仓库里的同一篇）时，把它的图片一起移过去。 */
export const moveImages = (fromId, toId) =>
  withStore('readwrite', store => {
    store.index('recordId').openCursor(IDBKeyRange.only(fromId)).onsuccess = event => {
      const cursor = event.target.result
      if (!cursor) return
      cursor.update({ ...cursor.value, recordId: toId })
      cursor.continue()
    }
  })

/** 删除不属于任何现存文章记录的图片（例如文章已被永久删除，或浏览器数据被部分清理）。 */
export const pruneImages = recordIds =>
  withStore('readwrite', store => deleteWhere(store, null, entry => !recordIds.has(entry.recordId)))
