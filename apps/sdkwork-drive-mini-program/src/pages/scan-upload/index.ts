import {
  configureScanUploadRuntime,
  isRuntimeConfigured,
  signInWithWechat,
  uploadScanImage,
} from '../../runtime/scanUpload';
import { parseScanUploadTarget, type ScanUploadTarget } from '../../runtime/target';
import { resolveWx } from '../../runtime/wx';

interface PickedImage {
  path: string;
  size: number;
  contentType: string;
  name: string;
}

interface PageState {
  phase: 'init' | 'ready' | 'uploading' | 'done' | 'error';
  message: string;
  progress: number;
  previewPath: string;
  configured: boolean;
}

let target: ScanUploadTarget | null = null;
let picked: PickedImage | null = null;

function contentTypeFor(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) {
    return 'image/png';
  }
  if (lower.endsWith('.webp')) {
    return 'image/webp';
  }
  if (lower.endsWith('.gif')) {
    return 'image/gif';
  }
  return 'image/jpeg';
}

Page({
  data: {
    phase: 'init',
    message: '正在准备…',
    progress: 0,
    previewPath: '',
    configured: true,
  } as PageState,

  async onLoad(options: Record<string, string | undefined>) {
    const configured = isRuntimeConfigured();
    if (!configured) {
      this.setData({
        phase: 'error',
        configured: false,
        message: '当前小程序未配置 Drive 服务地址，无法上传。',
      });
      return;
    }
    target = parseScanUploadTarget(options);
    if (target === null) {
      this.setData({
        phase: 'error',
        message: '二维码无效或已过期，请在电脑端重新发起。',
      });
      return;
    }
    try {
      configureScanUploadRuntime();
      await signInWithWechat();
      this.setData({ phase: 'ready', message: '选择图片后上传，电脑端会自动继续。' });
    } catch (error) {
      this.setData({
        phase: 'error',
        message: error instanceof Error && error.message !== '' ? error.message : '微信登录失败，请稍后重试。',
      });
    }
  },

  chooseImage() {
    const wx = resolveWx();
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (result) => {
        const file = result.tempFiles[0];
        if (file === undefined) {
          return;
        }
        const name = file.tempFilePath.split('/').pop() ?? 'image.jpg';
        picked = {
          path: file.tempFilePath,
          size: file.size,
          contentType: contentTypeFor(file.tempFilePath),
          name,
        };
        this.setData({
          phase: 'ready',
          previewPath: file.tempFilePath,
          progress: 0,
          message: '已选择图片，点击上传。',
        });
      },
      fail: () => {
        this.setData({ message: '未选择图片。' });
      },
    });
  },

  async upload() {
    if (target === null || picked === null) {
      return;
    }
    this.setData({ phase: 'uploading', progress: 0, message: '上传中 0%' });
    try {
      await uploadScanImage(target, picked, (percent) => {
        this.setData({ progress: percent, message: `上传中 ${percent}%` });
      });
      this.setData({ phase: 'done', progress: 100, message: '上传成功，请回到电脑端继续。' });
      resolveWx().showToast({ title: '上传成功', icon: 'success' });
    } catch (error) {
      this.setData({
        phase: 'error',
        message: error instanceof Error && error.message !== '' ? error.message : '上传失败，请重试。',
      });
    }
  },

  close() {
    const host = resolveWx() as { exitMiniProgram?: (options?: { fail?: () => void }) => void };
    if (typeof host.exitMiniProgram === 'function') {
      host.exitMiniProgram({});
    }
  },
});
