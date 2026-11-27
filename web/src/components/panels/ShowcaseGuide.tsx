import { useDesktopCopy } from "../../i18n/desktopCopy";
import { useState } from 'react';
export function ShowcaseGuide() {
  const t = useDesktopCopy();
  const sections = [{
    title: '开始制作',
    lead: '准备一张图片或一段视频，再确认 Steam 上已有对应展柜。',
    body: <>
    <ol><li>{t("在“制作”中添加素材。竖图默认选单幅，横图默认选单排 5 张，也可以自己切换。")}</li><li>{t("检查预览。要取其中一部分就点“编辑素材”；完整展示则保持原样。")}</li><li>{t("点“生成展柜切图”，完成后保存文件。")}</li><li>{t("按“Steam 助手”的上传步骤操作，回到个人资料编辑展柜，选择刚上传的作品。")}</li></ol>
    <p>{t("静态图片输出 PNG，视频或动图输出 GIF。生成文件不会自动上传，也不会解锁 Steam 展柜。")}</p>
  </>
  }, {
    title: '选哪种展柜',
    lead: '按想要的排列选。竖图通常适合单幅，横图通常适合一排切片，这只是推荐。',
    body: <>
    <div className="guide-layouts"><article><div className="layout-diagram single"><i /></div><h3>{t("单幅")}</h3><p>{t("一张完整作品。默认宽 630 像素，高度跟随素材比例，适合长竖图。")}</p></article><article><div className="layout-diagram double"><i /><i /></div><h3>{t("主图与侧图")}</h3><p>{t("左右拼成同一幅图。主图宽 506、侧图宽 100 像素，两张高度相同。")}</p></article><article><div className="layout-diagram slices">{[1, 2, 3, 4, 5].map(n => <i key={n} />)}</div><h3>{t("创意工坊切片")}</h3><p>{t("默认每排 5 张，每张宽 150 像素，可选 1、2、3 排。")}</p></article></div>
    <p>{t("这些是本工具的默认输出尺寸。Steam 展柜并非所有图片都固定“宽 × 高”；高度会随作品、展柜类型和上传方式变化。指南预设会居中裁成 195 × 195 的正方形。")}</p>
  </>
  }, {
    title: '两排与三排',
    lead: '把同一幅图从上到下接起来，需要足够高的原图。',
    body: <>
    <ul><li>{t("1 排生成 5 张，2 排生成 10 张，3 排生成 15 张。")}</li><li>{t("每张仍是独立文件；默认宽度保持 150 像素。不会把三排强行缩进一排的显示区域。")}</li><li>{t("按原图比例计算总高度，再分到各排。增加排数不会凭空增加画面，也不会重复同一行。")}</li></ul>
    <p className="guide-example">{t("例如：750 × 1800 的原图，选三排，得到 15 张 150 × 600 的切片；选两排，得到 10 张 150 × 900 的切片。")}</p>
    <p>{t("先确认 Steam 已解锁足够排数，再按文件编号从左到右、从上到下摆放。想让每排都更高，需要更高的原图；放大低清图片不能补回细节。")}</p>
  </>
  }, {
    title: '完整显示与裁剪',
    lead: '预览中的大小、生成文件的尺寸和裁剪是三件不同的事。',
    body: <>
    <ul><li>{t("单幅默认保留整张图的比例，长图向下延伸。页面滚动不会裁掉输出内容。")}</li><li>{t("“尺寸与背景”中的高度留空：按原比例输出。")}</li><li>{t("填写高度并选“裁剪填满”：超出范围的部分会被裁掉。")}</li><li>{t("选“留白保全”：保留完整画面，空白处按背景设置填充。")}</li><li>{t("“编辑素材”可手动截取画面；视频还可以选起止时间。")}</li></ul>
    <p>{t("文件太大时，先缩短视频，再尝试降低帧率或选择更省空间的压缩方式。预览不能代替上传后的 Steam 实际显示检查。")}</p>
  </>
  }, {
    title: '保存与美化资源',
    lead: '生成后的作品可以在素材库继续查看，重要作品也请另存一份。',
    body: <>
    <ul><li>{t("生成结果可保存为 ZIP；解压后按编号上传。")}</li><li>{t("素材库可查看作品、写备注和再次导出。清除作品前请确认已保存需要的文件。")}</li><li>{t("“美化资源”提供外部网站链接：背景裁切、字符画、图片转字符画、艺术字和 Steam 表情。")}</li><li>{t("字符画和艺术字需要复制文字后粘贴到简介或留言；不要把示例图片当成可粘贴文字。")}</li><li>{t("背景素材下载不等于获得可装备的背景；Steam 专用表情通常需要账号拥有后才能正常使用。")}</li></ul>
    <p>{t("粘贴后查看自己的个人资料，检查换行和对齐；不同设备上的效果可能有差别。")}</p>
  </>
  }];
  const [active, setActive] = useState(0);
  return <div className="guide-browser"><nav className="content-menu" aria-label={t("指南主题")}>{sections.map((s, i) => <button type="button" key={t(s.title)} aria-current={active === i ? 'page' : undefined} onClick={() => setActive(i)}>{t(s.title)}</button>)}</nav><article className="guide-content" key={active}><h2>{t(sections[active].title)}</h2><p className="guide-lead">{t(sections[active].lead)}</p>{sections[active].body}</article></div>;
}
