import { afterEach, describe, expect, it, vi } from 'vitest'

import { downloadFile, saveFile } from './download'

const okResponse = () => ({ ok: true, blob: vi.fn().mockResolvedValue(new Blob(['x'])) })
const failResponse = (status: number, statusText = '') => ({ ok: false, status, statusText })

const stubDownload = () => {
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn().mockReturnValue('blob:x'),
    revokeObjectURL: vi.fn(),
  })
  const fetchMock = vi.fn().mockResolvedValue(okResponse())
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('saveFile', () => {
  it('clicks a detached anchor, cleans it up, and falls back to a default filename', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    saveFile('blob:x', 'report.csv')
    expect(click).toHaveBeenCalled()
    expect(document.querySelector('a')).toBeNull()

    const appendChild = vi.spyOn(document.body, 'appendChild')
    saveFile('blob:x', '')
    expect((appendChild.mock.calls[0]?.[0] as HTMLAnchorElement).download).toBe('file-name')
  })
})

describe('downloadFile', () => {
  it('sends the bearer token when available or an empty Authorization header otherwise', async () => {
    const fetchMock = stubDownload()
    await downloadFile('/api/report', 'text/csv', 'r.csv', { getToken: () => 'tok' })
    expect(fetchMock).toHaveBeenCalledWith('/api/report', {
      headers: { Accept: 'text/csv', Authorization: 'Bearer tok' },
    })

    await downloadFile('/api/report', 'text/csv', 'r.csv')
    expect(fetchMock.mock.calls[1]?.[1].headers.Authorization).toBe('')
  })

  it.each([
    ['unhandled 500', 500, 'Server Error', 'Download failed: 500 Server Error', undefined, 1],
    ['in-app 403', 403, 'Forbidden', 'Download failed: 403 Forbidden', undefined, 0],
    ['opaque 0 without options', 0, '', 'Download failed', undefined, null],
    ['proxy 502 overrides shouldCapture', 502, '', 'Download failed: 502', () => false, 1],
  ])(
    'throws described error for %s',
    async (_label, status, statusText, message, shouldCapture, captures) => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(failResponse(status, statusText)))
      const captureException = vi.fn()
      const options = captures === null ? undefined : { captureException, shouldCapture }

      await expect(downloadFile('/api/report', 'text/csv', 'r.csv', options)).rejects.toMatchObject(
        { message, status, url: '/api/report', filename: 'r.csv' },
      )
      if (captures !== null) expect(captureException).toHaveBeenCalledTimes(captures)
    },
  )
})
