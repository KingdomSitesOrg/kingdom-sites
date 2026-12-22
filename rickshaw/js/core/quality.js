// Quality presets. `ctx.q` is the live settings object; every system reads its
// budget from here, so a phone and a gaming PC run the same game.

export const PRESETS = {
  low: {
    name: 'low', dpr: 1, minScale: 0.6, msaa: 0, fxaa: true, ao: false, bloom: true, motionBlur: false,
    shadowSize: 1024, shadowFar: 70, texScale: 0.5, aniso: 2, viewDist: 420, propDist: 90, treeDist: 420, treeNear: 35,
    cropDist: 45, cropDensity: 0.35, grassDist: 0, people: 60, peopleDist: 90, traffic: 14, particles: 500, clutter: 0.45, mobile: true,
  },
  medium: {
    name: 'medium', dpr: 1.35, minScale: 0.6, msaa: 4, fxaa: false, ao: false, bloom: true, motionBlur: true,
    shadowSize: 1536, shadowFar: 110, texScale: 0.5, aniso: 4, viewDist: 560, propDist: 130, treeDist: 560, treeNear: 55,
    cropDist: 75, cropDensity: 0.6, grassDist: 28, people: 120, peopleDist: 130, traffic: 22, particles: 1100, clutter: 0.75,
  },
  high: {
    name: 'high', dpr: 1.5, minScale: 0.65, msaa: 4, fxaa: false, ao: true, bloom: true, motionBlur: true,
    shadowSize: 2048, shadowFar: 160, texScale: 1, aniso: 8, viewDist: 720, propDist: 190, treeDist: 720, treeNear: 80,
    cropDist: 110, cropDensity: 1, grassDist: 45, people: 200, peopleDist: 180, traffic: 32, particles: 2200, clutter: 1,
  },
  ultra: {
    name: 'ultra', dpr: 2, minScale: 0.75, msaa: 4, fxaa: false, ao: true, bloom: true, motionBlur: true,
    shadowSize: 3072, shadowFar: 220, texScale: 1, aniso: 16, viewDist: 900, propDist: 260, treeDist: 900, treeNear: 120,
    cropDist: 160, cropDensity: 1.4, grassDist: 65, people: 300, peopleDist: 240, traffic: 42, particles: 3500, clutter: 1.2,
  },
};

export function detectPreset() {
  const touch = matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  const small = Math.min(screen.width, screen.height) < 900;
  if (touch && small) {
    // iPhones report few cores but have strong graphics chips: tell them apart by the screen instead.
    const apple = /iPhone|iPad/.test(navigator.userAgent);
    return apple ? (devicePixelRatio >= 3 ? 'medium' : 'low') : (navigator.hardwareConcurrency || 4) >= 8 ? 'medium' : 'low';
  }
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* fall through */ }
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 'low';
  if (/rtx|radeon rx|apple m\d|geforce gtx 1[0-9]|arc a/i.test(gpu)) return 'high';
  if (/intel|uhd|iris|mali|adreno/i.test(gpu)) return 'medium';
  return 'high';
}
