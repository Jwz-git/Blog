import { describe, expect, it } from 'vitest'
import { matchesArticle, pageItems, searchTerms } from '../apps/web/src/composables/useArticleFilters.js'
import { mergeRecords, recordsToStore, sameContent, staticRecordOf } from '../apps/web/src/composables/useManagedArticles.js'
import { normalizeImageName, parseTags } from '../apps/web/src/composables/useStudio.js'
import { articleSource, localDate, slugify } from '../apps/web/src/utils/articleFile.js'
import { parseArticle } from '../packages/content/src/articles.ts'

const article = {
  slug: 'cmake-notes',
  title: 'CMake学习笔记',
  date: '2025-10-10',
  type: '知识',
  tags: ['学习', '笔记'],
  series: '',
  summary: '整理 CMake 常用变量',
  searchText: 'add_executable target_link_libraries'
}
const repository = staticRecordOf({ ...article, markdown: '正文' })

describe('article filters', () => {
  it('splits the query into lowercase terms', () => {
    expect(searchTerms('  CMake   Target ')).toEqual(['cmake', 'target'])
    expect(searchTerms('')).toEqual([])
  })

  it('requires every search term and every active filter to match', () => {
    expect(matchesArticle(article, { q: 'cmake TARGET_link' })).toBe(true)
    expect(matchesArticle(article, { q: 'cmake python' })).toBe(false)
    expect(matchesArticle(article, { type: '知识', year: '2025', tag: '笔记' })).toBe(true)
    expect(matchesArticle(article, { year: '2026' })).toBe(false)
    expect(matchesArticle(article, { tag: '思考' })).toBe(false)
    expect(matchesArticle(article, { series: 'CMake' })).toBe(false)
  })

  it('collapses long pagination with unique keys', () => {
    expect(pageItems(1, 3).map(item => item.page)).toEqual([1, 2, 3])
    const middle = pageItems(6, 12)
    expect(middle.map(item => item.page ?? '…')).toEqual([1, '…', 5, 6, 7, '…', 12])
    expect(new Set(middle.map(item => item.key)).size).toBe(middle.length)
    expect(pageItems(1, 12).map(item => item.page ?? '…')).toEqual([1, 2, 3, 4, 5, '…', 12])
    expect(pageItems(12, 12).map(item => item.page ?? '…')).toEqual([1, '…', 8, 9, 10, 11, 12])
  })
})

describe('managed articles', () => {
  it('ignores line-ending differences when comparing content', () => {
    expect(sameContent({ ...repository.content, body: 'a\r\nb' }, { ...repository.content, body: 'a\nb' })).toBe(true)
    expect(sameContent(repository.content, { ...repository.content, tags: ['学习'] })).toBe(false)
  })

  it('prefers fresh repository data unless the article was edited locally', () => {
    const stale = { ...repository, content: { ...repository.content, body: '旧缓存' } }
    expect(mergeRecords([stale], [repository])).toEqual([repository])

    const edited = { ...stale, modified: true, updatedAt: '2026-03-01T10:00:00.000Z' }
    const [merged] = mergeRecords([edited], [repository])
    expect(merged.content.body).toBe('旧缓存')
    expect(merged.modified).toBe(true)
  })

  it('keeps local drafts and trashed or removed repository articles', () => {
    const draft = { id: 'local-1', status: 'draft', content: { ...repository.content, title: '草稿' } }
    const removed = { ...repository, status: 'removed' }
    const merged = mergeRecords([removed, draft, { id: 'broken' }], [repository])
    expect(merged.map(record => [record.id, record.status])).toEqual([
      [repository.id, 'removed'],
      ['local-1', 'draft']
    ])
    expect(recordsToStore(merged)).toHaveLength(2)
    expect(recordsToStore([repository])).toEqual([])
  })
})

describe('writing studio helpers', () => {
  it('parses tags separated by Chinese or English punctuation', () => {
    expect(parseTags('学习，笔记、 Vue ,学习,')).toEqual(['学习', '笔记', 'Vue'])
  })

  it('normalizes image names and keeps the original extension', () => {
    expect(normalizeImageName(' my cover ', 'old.png')).toBe('my-cover.png')
    expect(normalizeImageName('a/b.webp', 'old.png')).toBe('a-b.webp')
    expect(normalizeImageName('   ', 'old.png')).toBe('')
  })

  it('builds slugs and local dates', () => {
    expect(slugify('Hello, Vue 3 World!')).toBe('hello-vue-3-world')
    expect(slugify('中文标题')).toBe('')
    expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })

  it('exports Markdown files that the content pipeline accepts', () => {
    const record = { status: 'draft', updatedAt: new Date(2026, 2, 3, 12).toISOString() }
    const content = { ...repository.content, date: '2026-03-01', type: '其他', summary: '摘要：含 "引号"', body: '## 小节\n\n正文' }
    const parsed = parseArticle('test.md', articleSource(record, content), { assetExists: () => true })
    expect(parsed).toMatchObject({
      title: content.title,
      slug: content.slug,
      date: '2026-03-01',
      updated: '2026-03-03',
      type: '其他',
      draft: true,
      summary: content.summary
    })
  })
})
