export type InstallPlatform = 'ios' | 'android' | 'desktop'

type DeviceNavigator = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & {
  userAgentData?: { platform?: string; mobile?: boolean }
}

export function detectInstallDevice(device: DeviceNavigator) {
  const agent = device.userAgent
  const platform = device.userAgentData?.platform || device.platform
  // iPadOS can request desktop pages and identify itself as a Mac (as in Kerr).
  const ios = /iPhone|iPad|iPod/i.test(agent) || (device.platform === 'MacIntel' && device.maxTouchPoints > 1)
  const android = /Android/i.test(`${platform} ${agent}`)
  const mobile = ios || android || device.userAgentData?.mobile === true || /Mobile|Tablet/i.test(agent)
  return {
    mobile,
    platform: (ios ? 'ios' : mobile ? 'android' : 'desktop') as InstallPlatform,
    macSafari: !ios && /Mac/i.test(platform) && /Safari/i.test(agent) && !/Chrome|Chromium|Edg|OPR/i.test(agent),
    embedded: /Telegram|Instagram|FBAN|FBAV|; wv\)|Line\//i.test(agent),
  }
}
