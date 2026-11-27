import { describe, expect, it } from 'vitest'
import translations from './desktopTranslations.json'
import { desktopCopy } from './desktopCopy'

describe('desktop translations', () => {
  it('translates app-owned labels across creation, file selection, and help', () => {
    for (const label of [
      '展柜样式', '创意工坊', '五张切片', '艺术作品', '单幅作品', '指南方图',
      '每片 GIF ≤5 MB · 整组同步', '输出设置', '选择文件', '未选择文件',
      '选择图片或音乐', '恢复示例', '播放旋转', '暂停旋转', '点我听歌',
      '使用帮助', '添加素材，选择展柜样式。', '打开脚本与上传',
    ]) {
      expect(desktopCopy(label, 'en')).not.toMatch(/[\u3400-\u9fff]/u)
      expect(desktopCopy(label, 'zh')).toBe(label)
    }
  })

  it('keeps English desktop messages nonempty', () => {
    expect(Object.values(translations.en).every(value => value.trim().length > 0)).toBe(true)
  })
  it('switches comments, resources and guide text while preserving links and source Chinese', () => {
    expect(desktopCopy('个人资料留言规则', 'en')).toBe('Profile comment rules')
    expect(desktopCopy('个人资料留言规则', 'zh')).toBe('个人资料留言规则')
    expect(desktopCopy('https://steam.design/', 'en')).toBe('https://steam.design/')
    for (const locale of ['zh', 'en'] as const) expect(desktopCopy('[b]文字[/b]', locale)).toMatch(/^\[b\].+\[\/b\]$/)
  })
})
