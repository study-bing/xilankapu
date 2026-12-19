/**
 * file:// 打开时的引导层。
 *
 * 为什么要这层：双击「打开我.html」时地址是 file://，浏览器把每个本地图片都当成跨域资源，
 * three.js 把图片上传成 WebGL 贴图时会抛 SecurityError，纹样 3D 检视器、DIY 3D 预览就
 * 只能退回静态图；另外 file:// 的本地存储和 http://127.0.0.1:4173 不互通，学生在双击模式
 * 里改的内容，换启动脚本打开就看不见。
 *
 * 所以双击进来先讲清楚：用包里的启动脚本，地址 127.0.0.1:4173，效果和开发环境一致。
 * 学生确实要先用双击看个大概，也给一条「先不用 3D，继续浏览」的路，本次会话内不再弹。
 */
const PORT = 4173
const SKIP_KEY = 'xilan_file_guard_skip'

export function installFileProtocolGuard() {
  if (typeof window === 'undefined' || window.location.protocol !== 'file:') return
  try {
    if (sessionStorage.getItem(SKIP_KEY) === '1') return
  } catch (e) {
    /* 隐私模式下读不到，照常提示 */
  }

  const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)
  const launcher = isMac ? '双击启动（Mac）.command' : '双击启动（Windows）.bat'

  const mask = document.createElement('div')
  mask.id = 'file-protocol-guard'
  mask.setAttribute('role', 'dialog')
  mask.setAttribute('aria-modal', 'true')
  mask.innerHTML = `
    <div class="fpg-card">
      <p class="fpg-eyebrow">展厅需要本地小服务</p>
      <h2 class="fpg-title">先双击包里的「${launcher}」</h2>
      <p class="fpg-lead">你现在是直接双击 html 打开的（地址以 file:// 开头）。
        这种打开方式下，浏览器不允许网页读取本机图片，纹样 3D、DIY 3D 预览会自动退回静态图，
        看起来就像「3D 没了」。</p>
      <ol class="fpg-steps">
        <li>关掉这个页面；</li>
        <li>回到解压出来的文件夹，${isMac ? '双击「双击启动（Mac）.command」' : '双击「双击启动（Windows）.bat」'}；</li>
        <li>浏览器会自动打开 <b>http://127.0.0.1:${PORT}</b>，从这里进就是完整效果。</li>
      </ol>
      <p class="fpg-note">看到「127.0.0.1 拒绝连接」，说明脚本还没跑起来：${isMac
        ? '右键脚本 → 打开（首次会被系统拦一次）。'
        : '关掉旧窗口重新双击脚本，或换 Chrome / Edge 再试。'}</p>
      <div class="fpg-actions">
        <a class="fpg-primary" href="http://127.0.0.1:${PORT}/${window.location.hash || '#/portal'}">我已经启动了，进去</a>
        <button class="fpg-ghost" type="button" data-skip>先不用 3D，继续浏览</button>
      </div>
      <p class="fpg-tip">继续浏览只看图片和文案，3D 不可用；在这里改的内容也不会带到启动脚本那边。</p>
    </div>
  `

  const style = document.createElement('style')
  style.textContent = `
    #file-protocol-guard {
      position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center;
      padding: 24px; background: radial-gradient(120% 90% at 50% 0%, #2a1c14 0%, #120e0b 55%, #0a0807 100%);
      font-family: 'KaiTi', '楷体', 'STKaiti', 'Kaiti SC', 'Songti SC', serif; color: #ecdcbe;
    }
    #file-protocol-guard .fpg-card {
      width: min(680px, 94vw); max-height: 92vh; overflow: auto; padding: 34px 38px 30px;
      border: 1px solid rgba(217, 178, 111, 0.34); border-radius: 20px;
      background: linear-gradient(160deg, rgba(38, 27, 20, 0.96), rgba(18, 14, 11, 0.98));
      box-shadow: 0 30px 90px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 233, 190, 0.08);
    }
    #file-protocol-guard .fpg-eyebrow {
      margin: 0 0 10px; font-size: 13px; letter-spacing: 0.32em; text-transform: uppercase; color: #c9a163;
    }
    #file-protocol-guard .fpg-title { margin: 0 0 16px; font-size: 27px; font-weight: 400; letter-spacing: 0.04em; color: #f6e6c8; }
    #file-protocol-guard .fpg-lead { margin: 0 0 18px; font-size: 16px; line-height: 1.85; color: #cdbda3; }
    #file-protocol-guard .fpg-steps { margin: 0 0 16px; padding-left: 22px; font-size: 16px; line-height: 1.95; color: #e6d6ba; list-style: decimal; }
    #file-protocol-guard .fpg-steps li { list-style: decimal; }
    #file-protocol-guard .fpg-steps li::marker { color: #c9a163; }
    #file-protocol-guard .fpg-steps b { color: #f0c987; font-weight: 400; }
    #file-protocol-guard .fpg-note { margin: 0 0 22px; font-size: 14px; line-height: 1.8; color: #a8998a; }
    #file-protocol-guard .fpg-actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    #file-protocol-guard .fpg-primary {
      display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 26px;
      border-radius: 999px; background: linear-gradient(135deg, #a8402f, #8f3049); color: #fff5e6;
      text-decoration: none; font-size: 16px; letter-spacing: 0.06em; border: 1px solid rgba(255, 220, 170, 0.24);
    }
    #file-protocol-guard .fpg-ghost {
      min-height: 46px; padding: 0 20px; border-radius: 999px; cursor: pointer;
      background: transparent; color: #c7b69b; border: 1px solid rgba(217, 178, 111, 0.35);
      font-family: inherit; font-size: 15px; letter-spacing: 0.04em;
    }
    #file-protocol-guard .fpg-ghost:hover { color: #f0c987; border-color: rgba(240, 201, 135, 0.6); }
    #file-protocol-guard .fpg-tip { margin: 16px 0 0; font-size: 13px; line-height: 1.7; color: #8d7f70; }
  `

  document.head.appendChild(style)
  document.body.appendChild(mask)

  mask.querySelector('[data-skip]').addEventListener('click', () => {
    try {
      sessionStorage.setItem(SKIP_KEY, '1')
    } catch (e) {
      /* 忽略 */
    }
    mask.remove()
  })
}
