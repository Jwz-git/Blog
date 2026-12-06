import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import JSZip from 'jszip'
import { articles } from '../apps/web/src/generated/articles.js'

const admin = { id: '1', login: 'admin', avatarUrl: '', role: 'admin' }
const reader = { id: '2', login: 'reader', avatarUrl: '', role: 'user' }

/** 模拟 VPS 接口：/me 返回指定用户，其余互动接口返回空数据。 */
async function mockApi(page, user = null, { comments = [] } = {}) {
  await page.route('**/api/v1/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/me')) return route.fulfill({ json: user })
    if (url.pathname.endsWith('/stats')) return route.fulfill({ json: { views: 12, likes: 3, liked: false } })
    if (url.pathname.endsWith('/views')) return route.fulfill({ json: { ok: true, counted: true } })
    if (url.pathname.endsWith('/comments') && route.request().method() === 'GET') return route.fulfill({ json: comments })
    return route.fulfill({ status: 201, json: { ok: true } })
  })
}

/** 替换写作台编辑器里的全部正文：模拟一次粘贴，和真实输入走同一条路径。 */
async function setEditorText(page, text) {
  const editor = page.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await editor.evaluate((element, value) => {
    const data = new DataTransfer()
    data.setData('text/plain', value)
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, text)
}

/** 写作台里某篇文章保存在本地的正文；草稿停止输入约 1 秒后会自动保存。 */
const storedBody = (page, title) =>
  page.evaluate(value => {
    const records = JSON.parse(localStorage.getItem('jwz-managed-articles-v1') || '[]')
    return records.find(record => record.content.title === value)?.content.body ?? null
  }, title)

/** 打开写作台右侧的文章设置面板（默认收起）。 */
async function openSettings(page) {
  const toggle = page.getByRole('button', { name: '文章设置', exact: true })
  if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.click()
}

test('home, article search and 404 work', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible()
  await page.goto('/articles')
  await page.getByPlaceholder('搜索标题、标签或正文…').fill('CMake')
  await expect(page.getByRole('heading', { name: 'CMake学习笔记' })).toBeVisible()
  await expect(page).toHaveURL(/q=CMake/)
  await page.goto('/missing-page')
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
})

test('article filters are kept in the URL', async ({ page }) => {
  await page.goto('/articles')
  const categories = page.getByRole('group', { name: '分类' })
  // 没有文章的分类不显示
  await expect(categories.getByRole('button', { name: /其他/ })).toHaveCount(0)
  await categories.getByRole('button', { name: /知识/ }).click()
  await expect(page).toHaveURL(/type=%E7%9F%A5%E8%AF%86/)
  const knowledge = articles.filter(article => !article.draft && article.type === '知识').length
  await expect(page.locator('.article-card')).toHaveCount(knowledge)
  await page.reload()
  await expect(page.locator('.article-card')).toHaveCount(knowledge)
  await page.getByRole('button', { name: '清除全部' }).click()
  await expect(page).toHaveURL(/\/articles$/)
  await expect(page.locator('.article-card').first()).toBeVisible()
  await page.goto('/tags/%E6%80%9D%E8%80%83')
  await expect(page).toHaveURL(/\/articles\?tag=/)
})

test('theme choice persists', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /当前主题/ }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/)
})

test('light theme keeps code blocks readable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'light'))
  await page.goto('/articles/cmake-notes')
  const code = page.locator('.article-content pre code').first()
  await expect(code).toBeVisible()
  await expect(code).toHaveCSS('color', 'rgb(48, 53, 47)')
  await expect(page.locator('.article-content pre').first()).toHaveCSS('background-color', 'rgb(238, 233, 223)')
})

test('code blocks can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/articles/cmake-notes')
  const button = page.locator('[data-copy-code]').first()
  await button.click()
  await expect(button).toContainText('已复制')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied.length).toBeGreaterThan(0)
})

test('articles show reading progress in the top bar and the table of contents', async ({ page }) => {
  await page.goto('/articles/cmake-notes')
  await expect(page.getByRole('progressbar', { name: '阅读进度' })).toHaveCount(1)
  const progress = page.locator('.toc-nav')
  await expect(progress).toHaveCSS('--toc-progress', '0%')
  await page.locator('.article-content').evaluate(element => {
    window.scrollTo(0, element.getBoundingClientRect().bottom + window.scrollY)
  })
  await expect
    .poll(async () =>
      Number((await progress.evaluate(element => getComputedStyle(element).getPropertyValue('--toc-progress'))).replace('%', ''))
    )
    .toBeGreaterThan(95)
  await expect(page.locator('.toc-sidebar')).toHaveCSS('position', 'sticky')
})

test('narrow screens get a collapsible table of contents', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/articles/cmake-notes')
  await expect(page.locator('.toc-sidebar')).toBeHidden()
  const toc = page.locator('.toc-inline')
  await toc.locator('summary').click()
  const link = toc.locator('nav a').nth(2)
  const id = (await link.getAttribute('href')).slice(1)
  await link.click()
  await expect(toc).not.toHaveAttribute('open', '')
  await expect.poll(() => page.evaluate(target => document.getElementById(target).getBoundingClientRect().top, id)).toBeLessThan(160)
})

test('article covers live on list cards, not detail headers', async ({ page }) => {
  await page.goto('/articles')
  await expect(page.locator('.article-card-media img').first()).toBeVisible()
  await page.locator('.article-card').first().click()
  await expect(page.locator('.article-header .header-cover')).toHaveCount(0)
})

test('arrow keys switch articles but not while typing a comment', async ({ page }) => {
  await mockApi(page, reader)
  await page.goto('/articles/reflection-on-the-present')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('反思现状')
  const input = page.getByLabel('写评论')
  await input.click()
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/reflection-on-the-present/)
  await input.blur()
  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(/am-i-doomed/)
})

test('comments render as threads and replies keep their parent', async ({ page }) => {
  const comments = [
    {
      id: '1',
      articleSlug: 'am-i-doomed',
      body: '写得很真诚',
      status: 'visible',
      parentId: null,
      createdAt: '2026-03-01T08:00:00.000Z',
      updatedAt: '2026-03-01T08:00:00.000Z',
      author: { id: '3', login: 'alice', avatarUrl: '', role: 'user' }
    },
    {
      id: '2',
      articleSlug: 'am-i-doomed',
      body: '谢谢！',
      status: 'visible',
      parentId: '1',
      createdAt: '2026-03-01T09:00:00.000Z',
      updatedAt: '2026-03-01T09:00:00.000Z',
      author: admin
    }
  ]
  await mockApi(page, reader, { comments })
  let posted = null
  await page.route('**/api/v1/articles/am-i-doomed/comments', route => {
    if (route.request().method() === 'POST') {
      posted = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { id: '3' } })
    }
    return route.fulfill({ json: comments })
  })
  await page.goto('/articles/am-i-doomed')
  await expect(page.locator('.comment')).toHaveCount(2)
  await expect(page.locator('.comment.is-reply')).toContainText('回复 @alice')
  await expect(page.locator('.comment.is-reply')).toContainText('博主')
  await page.locator('.comment').first().getByRole('button', { name: '回复' }).click()
  await page.getByLabel('回复 @alice').fill('同感')
  await page.getByRole('button', { name: '发布回复' }).click()
  await expect.poll(() => posted).toEqual({ body: '同感', parentId: '1' })
})

test.describe('touch screens', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 780 } })

  test('music player buttons respond to taps', async ({ page }) => {
    await page.goto('/')
    const player = page.getByRole('region', { name: '音乐播放器' })
    // 手机上播放器默认收成一张唱片，先点开
    await player.getByRole('button', { name: /展开播放器/ }).tap()
    const title = player.locator('.player-title')
    const first = await title.textContent()
    await player.getByRole('button', { name: '下一首' }).tap()
    await expect(title).not.toHaveText(first)
    const handle = player.locator('.player-handle')
    await handle.tap()
    await expect(handle).toHaveAttribute('aria-expanded', 'true')
    await expect(player.getByRole('list', { name: '播放列表' })).toBeVisible()
    await player.getByRole('button', { name: '收起播放器' }).tap()
    await expect(player.getByRole('button', { name: /展开播放器/ })).toBeVisible()
    await expect(player.getByRole('list', { name: '播放列表' })).toHaveCount(0)
  })
})

test('VPS writing entry and route are restricted to administrators', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: null }))
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'GitHub 登录' })).toBeVisible()
  await expect(page.getByRole('link', { name: '写作' })).toHaveCount(0)
  await page.goto('/write')
  await expect(page).toHaveURL('/')
})

test('writing studio keeps drafts when saving and creating articles', async ({ page }) => {
  test.setTimeout(60000)
  await page.route('**/api/v1/me', route => route.fulfill({ json: admin }))
  await page.goto('/write')
  await expect(page.locator('.draft-item.published').filter({ hasText: 'CMake学习笔记' })).toBeVisible()
  const title = page.getByLabel('标题', { exact: true })
  const editor = page.locator('.cm-content')
  await page.getByRole('button', { name: '新建', exact: true }).click()
  await title.fill('Vue 写作测试')
  await setEditorText(page, '## 第一节\n\n这是预览正文，~~仅删除这段~~，其余正常。')
  await expect.poll(() => storedBody(page, 'Vue 写作测试')).toBe('## 第一节\n\n这是预览正文，~~仅删除这段~~，其余正常。')

  // 实时预览：光标不在标题行时隐藏 #，显示成标题样式
  await expect(page.locator('.cm-line.cm-lp-h2')).toHaveText('第一节')
  // 阅读视图和文章页使用同一个渲染器
  await page.getByRole('button', { name: '阅读视图' }).click()
  await expect(page.locator('.preview-article')).toContainText('Vue 写作测试')
  await expect(page.locator('.preview-article')).toContainText('这是预览正文')
  await expect(page.locator('.preview-article del')).toHaveText('仅删除这段')
  await page.getByRole('button', { name: '返回编辑' }).click()

  await openSettings(page)
  await page.locator('.image-picker input').setInputFiles('apps/web/public/image/4.png')
  await page.locator('.image-insert').click()
  await expect.poll(() => storedBody(page, 'Vue 写作测试')).toMatch(/\/image\/4\.png/)
  await expect(page.locator('.cm-lp-image img')).toHaveAttribute('src', /^blob:/)
  page.once('dialog', dialog => dialog.accept('renamed.png'))
  await page.getByRole('button', { name: '重命名图片：4.png' }).click()
  await expect.poll(() => storedBody(page, 'Vue 写作测试')).toMatch(/\/image\/renamed\.png/)
  await expect(page.locator('.cm-lp-image img')).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: '删除图片：renamed.png' }).click()
  await expect.poll(() => storedBody(page, 'Vue 写作测试')).not.toMatch(/renamed\.png/)
  await expect(page.locator('.cm-lp-image')).toHaveCount(0)
  await page.locator('.cover-drop input').setInputFiles('apps/web/public/image/5.png')
  page.once('dialog', dialog => dialog.accept('cover-renamed.png'))
  await page.getByRole('button', { name: '重命名', exact: true }).click()
  await expect(page.locator('.cover-file')).toContainText('cover-renamed.png')

  // 格式工具：再点一次取消格式，修改都可以撤销
  await setEditorText(page, '撤销测试')
  await expect(editor).toHaveText('撤销测试')
  await page.keyboard.press('ControlOrMeta+a')
  await page.getByTitle('粗体（Ctrl+B）').click()
  await expect(editor).toHaveText('**撤销测试**')
  await page.getByTitle('粗体（Ctrl+B）').click()
  await expect(editor).toHaveText('撤销测试')
  await page.getByTitle('粗体（Ctrl+B）').click()
  await expect(editor).toHaveText('**撤销测试**')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor).toHaveText('撤销测试')

  await page.getByRole('button', { name: '新建', exact: true }).click()
  await expect(page.locator('.draft-item').filter({ hasText: 'Vue 写作测试' })).toBeVisible()
  await expect(title).toHaveValue('')
  await title.fill('第二篇草稿')
  await page.keyboard.press('Control+s')
  await expect(page.getByText('已保存', { exact: true })).toBeVisible()
  await expect(page.locator('.draft-item').filter({ hasText: '第二篇草稿' })).toBeVisible()
  await page.goto('/articles')
  await expect(page.getByText('第二篇草稿', { exact: true })).toHaveCount(0)
  await page.goto('/write')
  await page.locator('.draft-item').filter({ hasText: '第二篇草稿' }).getByRole('button').first().click()
  await page.getByRole('button', { name: '本地发布', exact: true }).click()
  await page.goto('/articles')
  const cardWithoutCover = page.locator('.article-card').filter({ hasText: '第二篇草稿' })
  await expect(cardWithoutCover).toBeVisible()
  await expect(cardWithoutCover.locator('.article-card-media')).toHaveCount(0)
  // 首页最近文章：没有封面的文章只显示文字，不再用标题首字做占位图
  await page.goto('/')
  const recentWithoutCover = page.locator('.recent .article-card').filter({ hasText: '第二篇草稿' })
  await expect(recentWithoutCover).toBeVisible()
  await expect(recentWithoutCover.locator('.article-card-media')).toHaveCount(0)

  // 打开仓库文章但不修改，不应产生本地修改记录
  await page.goto('/write')
  await page.locator('.draft-item.published').filter({ hasText: 'CMake学习笔记' }).getByRole('button').first().click()
  await page.getByRole('button', { name: '新建', exact: true }).click()
  await expect(page.locator('.draft-item.published').filter({ hasText: 'CMake学习笔记' })).toContainText('已发布')

  page.once('dialog', dialog => dialog.accept())
  await page.locator('.draft-item').filter({ hasText: 'Vue 写作测试' }).getByRole('button', { name: /删除文章/ }).click()
  await page.getByRole('button', { name: /垃圾箱/ }).click()
  const trashed = page.locator('.trash-item').filter({ hasText: 'Vue 写作测试' })
  await expect(trashed).toBeVisible()
  await trashed.getByRole('button', { name: '恢复' }).click()
  await expect(page.locator('.draft-item').filter({ hasText: 'Vue 写作测试' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await page.locator('.draft-item').filter({ hasText: 'Vue 写作测试' }).getByRole('button', { name: /删除文章/ }).click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: '清空垃圾箱' }).click()
  await expect(page.locator('.trash-box')).toHaveCount(0)
})

test('local publication shows studio images and exports the right draft status', async ({ page }) => {
  await mockApi(page, admin)
  await page.goto('/write')
  await page.getByRole('button', { name: '新建', exact: true }).click()
  await page.getByLabel('标题', { exact: true }).fill('Local publication test')
  await openSettings(page)
  await page.getByRole('combobox', { name: '分类' }).selectOption('其他')
  await page.getByLabel('标签', { exact: true }).fill('测试')
  await page.locator('.cover-drop input').setInputFiles('apps/web/public/image/5.png')
  page.once('dialog', dialog => dialog.accept('local-cover.png'))
  await page.getByRole('button', { name: '重命名', exact: true }).click()
  await page.locator('.image-picker input').setInputFiles('apps/web/public/image/4.png')
  await page.locator('.image-insert').click()
  page.once('dialog', dialog => dialog.accept('local-body.png'))
  await page.getByRole('button', { name: '重命名图片：4.png' }).click()

  const exportZip = async name => {
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('button', { name: '更多操作' }).click()
    await page.getByRole('menuitem', { name }).click()
    const download = await downloadEvent
    return JSZip.loadAsync(await readFile(await download.path()))
  }
  const articlePath = 'content/articles/Local publication test.md'
  const draft = await exportZip('导出草稿')
  expect(await draft.file(articlePath).async('string')).toContain('draft: true')

  await page.getByRole('button', { name: '本地发布', exact: true }).click()
  const published = await exportZip('导出上线包')
  const source = await published.file(articlePath).async('string')
  expect(source).toContain('draft: false')
  expect(source).toContain('type: 其他')
  expect(source).toContain('cover: /image/local-cover.png')
  expect(published.file('apps/web/public/image/local-cover.png')).not.toBeNull()
  expect(published.file('apps/web/public/image/local-body.png')).not.toBeNull()

  const expectLocalImage = async image => {
    await expect(image).toHaveAttribute('src', /^blob:/)
    await image.scrollIntoViewIfNeeded()
    await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBeGreaterThan(0)
  }
  await page.goto('/')
  await expectLocalImage(page.locator('.recent .article-card').filter({ hasText: 'Local publication test' }).locator('img'))
  await page.goto('/articles')
  const otherCategory = page.getByRole('group', { name: '分类' }).getByRole('button', { name: /其他/ })
  await otherCategory.click()
  await expect(page).toHaveURL(url => url.searchParams.get('type') === '其他')
  const card = page.locator('.article-card').filter({ hasText: 'Local publication test' })
  await expect(card.locator('.type-badge')).toHaveText('其他')
  await expect(page.getByRole('heading', { name: 'CMake学习笔记' })).toHaveCount(0)
  await expectLocalImage(card.locator('img'))
  await card.click()
  await expect(page).toHaveURL('/articles/local-publication-test')
  await page.reload()
  await expectLocalImage(page.locator('.article-content img'))
})

test('writing studio survives every article being moved to the trash', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: admin }))
  await page.addInitScript(slugs => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    const records = slugs.map(slug => ({
      id: `static-${slug}`,
      status: 'trash',
      previousStatus: 'published',
      deletedAt: '2026-03-01T00:00:00.000Z',
      modified: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      content: { title: slug, slug, date: '2026-01-01', type: '随笔', tags: ['测试'], series: '', summary: '', cover: '', coverPosition: 'center', body: '正文' }
    }))
    localStorage.setItem('jwz-managed-articles-v1', JSON.stringify(records))
  }, articles.filter(article => !article.draft).map(article => article.slug))
  await page.goto('/write')
  await expect(page.getByLabel('标题', { exact: true })).toHaveValue('')
  await expect(page.locator('.draft-item.published')).toHaveCount(0)
})

/** 写作台图片异步写入 IndexedDB；刷新前等它真正写完，免得刷新打断还没提交的事务。 */
const storedImageNames = (page, field = 'name') =>
  page.evaluate(
    key =>
      new Promise(resolve => {
        const request = indexedDB.open('jwz-studio')
        request.onsuccess = () => {
          const db = request.result
          if (!db.objectStoreNames.contains('images')) return resolve([])
          const all = db.transaction('images').objectStore('images').getAll()
          all.onsuccess = () => resolve(all.result.map(entry => entry[key]).sort())
          all.onerror = () => resolve([])
        }
        request.onerror = () => resolve([])
      }),
    field
  )

test('writing studio keeps added images after a reload', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: admin }))
  await page.goto('/write')
  await page.getByRole('button', { name: '新建', exact: true }).click()
  await page.getByLabel('标题', { exact: true }).fill('图片保存测试')
  await openSettings(page)
  await page.locator('.image-picker input').setInputFiles('apps/web/public/image/4.png')
  await page.locator('.image-insert').click()
  await page.locator('.cover-drop input').setInputFiles('apps/web/public/image/5.png')
  await page.keyboard.press('Control+s')
  await expect(page.getByText('已保存', { exact: true })).toBeVisible()
  await expect.poll(() => storedImageNames(page)).toEqual(['4.png', '5.png'])

  await page.reload()
  await expect(page.getByLabel('标题', { exact: true })).toHaveValue('图片保存测试')
  await expect(page.locator('.image-item')).toHaveCount(1)
  await expect(page.locator('.image-item')).toContainText('4.png')
  await expect(page.locator('.cover-file')).toContainText('5.png')
  await expect(page.locator('.cm-lp-image img')).toHaveAttribute('src', /^blob:/)

  // 删除的图片刷新后不会再出现
  await page.getByRole('button', { name: '删除图片：4.png' }).click()
  await page.keyboard.press('Control+s')
  await expect.poll(() => storedImageNames(page)).toEqual(['5.png'])
  await page.reload()
  await expect(page.getByLabel('标题', { exact: true })).toHaveValue('图片保存测试')
  await expect(page.locator('.cover-file')).toContainText('5.png')
  await expect(page.locator('.image-item')).toHaveCount(0)
})

/** 写作台里写好、导出后已经放进仓库的文章：浏览器里还留着当时的本地记录。 */
function leftoverRecord(article, { content = {}, ...record } = {}) {
  const time = new Date().toISOString()
  return {
    id: `local-${article.slug}`,
    status: 'published',
    draftOrder: 0,
    createdAt: time,
    publishedAt: time,
    updatedAt: time,
    ...record,
    content: {
      title: article.title,
      slug: article.slug,
      date: article.date,
      type: article.type,
      tags: article.tags,
      series: article.series || '',
      summary: '',
      cover: article.cover,
      coverPosition: article.coverPosition,
      body: article.markdown.trim(),
      ...content
    }
  }
}

const studioEntry = (page, title) =>
  page.locator('.draft-list .draft-item').filter({ has: page.getByText(title, { exact: true }) })

test('studio articles that reach the repository are listed once', async ({ page }) => {
  await mockApi(page, admin)
  const [sameSlug, renamed] = articles.filter(article => !article.draft)
  // 第二篇导出后在仓库里改了 slug
  const leftovers = [leftoverRecord(sameSlug), leftoverRecord(renamed, { content: { slug: 'post-20261205-ab12' } })]
  await page.addInitScript(records => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('jwz-managed-articles-v1', JSON.stringify(records))
  }, leftovers)

  await page.goto('/')
  for (const article of [sameSlug, renamed]) {
    await expect(page.locator('.recent').getByRole('heading', { name: article.title, exact: true })).toHaveCount(1)
  }
  await page.goto('/write')
  for (const article of [sameSlug, renamed]) await expect(studioEntry(page, article.title)).toHaveCount(1)
  // 浏览器里留下的本地记录已经清掉
  expect(await page.evaluate(() => localStorage.getItem('jwz-managed-articles-v1'))).toBeNull()
})

test('studio edits made after an export stay as local changes with their images', async ({ page }) => {
  await mockApi(page, admin)
  const article = articles.filter(item => !item.draft)[2]
  const record = leftoverRecord(article, {
    exported: { hash: 'before-the-edit', base: '' },
    content: { body: `${article.markdown.trim()}\n\n![](/image/after-export.png)` }
  })
  await page.goto('/')
  await page.evaluate(async seed => {
    localStorage.setItem('jwz-managed-articles-v1', JSON.stringify([seed]))
    const blob = await (await fetch('/image/4.png')).blob()
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('jwz-studio', 1)
      request.onupgradeneeded = () =>
        request.result.createObjectStore('images', { keyPath: 'id' }).createIndex('recordId', 'recordId')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction('images', 'readwrite')
        const entry = { id: 'seed-image', recordId: seed.id, kind: 'body', name: 'after-export.png', blob, addedAt: Date.now() }
        transaction.objectStore('images').put(entry)
        transaction.oncomplete = () => resolve(db.close())
        transaction.onerror = () => reject(transaction.error)
      }
    })
  }, record)

  await page.goto('/write')
  const entry = studioEntry(page, article.title)
  await expect(entry).toHaveCount(1)
  await expect(entry).toContainText('本地修改')
  await entry.locator('.draft-open').click()
  await expect(page.locator('.doc-status')).toHaveText('本地修改')
  await openSettings(page)
  await expect(page.locator('.image-item')).toContainText('after-export.png')
  await expect.poll(() => storedImageNames(page, 'recordId')).toEqual([`static-${article.slug}`])
  // 随时可以丢掉本地修改，换回仓库版本
  await page.getByRole('button', { name: '更多操作' }).click()
  await expect(page.getByRole('menuitem', { name: '恢复仓库版本' })).toBeVisible()
})

test('a GitHub login that did not finish shows a hint and cleans up the address', async ({ page }) => {
  await page.route('**/api/v1/me', route => route.fulfill({ json: null }))
  await page.goto('/articles?login=failed')
  await expect(page.getByRole('alert')).toHaveText('GitHub 登录没有完成，请重试')
  await expect(page).toHaveURL('/articles')
  await page.getByRole('button', { name: '关闭提示' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
