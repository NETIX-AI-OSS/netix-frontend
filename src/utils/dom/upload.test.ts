// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MISSING_TOKEN_ERROR, uploadFile, uploadStaticFile } from './upload'

const OPTIONS = { endpoint: 'https://static.example/api/static/', getToken: () => 'tok' }

const jsonResponse = (status: number) => ({ status, json: vi.fn().mockResolvedValue({ id: 1 }) })

const stubUpload = (status = 201) => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse(status))
  vi.stubGlobal('fetch', fetchMock)
  return {
    fetchMock,
    call: () => fetchMock.mock.calls[0] as [string, RequestInit],
    body: () => (fetchMock.mock.calls[0] as [string, RequestInit])[1].body as FormData,
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('uploadStaticFile', () => {
  it('posts the three-part multipart body', async () => {
    const upload = stubUpload(201)

    await expect(uploadStaticFile('a.png', 'image/png', new Blob(['x']), OPTIONS)).resolves.toEqual(
      { id: 1 },
    )

    const [url, init] = upload.call()
    expect(url).toBe(OPTIONS.endpoint)
    expect(init.headers).toEqual({ Authorization: 'Bearer tok' })
    const body = upload.body()
    expect(body.get('name')).toBe('a.png')
    expect(body.get('mime')).toBe('image/png')
    expect(body.get('file')).toBeInstanceOf(Blob)
  })

  it('demands a token before touching the network', async () => {
    const { fetchMock } = stubUpload()
    await expect(
      uploadStaticFile('a.png', 'image/png', new Blob(['x']), { ...OPTIONS, getToken: () => null }),
    ).rejects.toThrow(MISSING_TOKEN_ERROR)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('throws the raw response on any other status', async () => {
    const response = jsonResponse(413)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
    await expect(uploadStaticFile('a.png', 'image/png', new Blob(['x']), OPTIONS)).rejects.toBe(
      response,
    )
  })
})

describe('uploadFile', () => {
  const file = (name: string, type: string) => new File(['x'], name, { type })

  it('sanitises commas out of the filename', async () => {
    const upload = stubUpload(200)
    await uploadFile(file('a,b.png', 'image/png'), OPTIONS)
    expect(upload.body().get('name')).toBe('a_b.png')
  })

  it('compresses images only when asked and a compressor is supplied', async () => {
    stubUpload(200)
    const compress = vi.fn().mockResolvedValue(new Blob(['small']))

    await uploadFile(file('a.png', 'image/png'), { ...OPTIONS, compressImages: true, compress })
    expect(compress).toHaveBeenCalledTimes(1)

    await uploadFile(file('a.pdf', 'application/pdf'), {
      ...OPTIONS,
      compressImages: true,
      compress,
    })
    await uploadFile(file('a.png', 'image/png'), { ...OPTIONS, compress })
    await uploadFile(file('a.png', 'image/png'), { ...OPTIONS, compressImages: true })
    expect(compress).toHaveBeenCalledTimes(1)
  })
})

describe('multipart filename', () => {
  it('sends a WAF-safe filename while keeping the real name in the name field', async () => {
    const upload = stubUpload(201)
    const raw = "Quotation for Children's City.pdf"
    await uploadStaticFile(raw, 'application/pdf', new Blob(['x']), OPTIONS)

    const body = upload.body()
    expect(body.get('name')).toBe(raw)
    expect((body.get('file') as File).name).toBe('Quotation for Children_s City.pdf')
  })

  it('keeps the uncompressed File path from leaking its raw name', async () => {
    const upload = stubUpload(201)
    await uploadFile(new File(['x'], "O'Brien HVAC.pdf", { type: 'application/pdf' }), OPTIONS)
    expect((upload.body().get('file') as File).name).toBe('O_Brien HVAC.pdf')
  })
})
