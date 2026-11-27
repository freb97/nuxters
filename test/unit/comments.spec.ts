import { Octokit } from 'octokit'
import { describe, expect, it } from 'vitest'
import { listRepositoryComments } from '../../scripts/utils/comments'

const PAGE_LIMIT = 3
const START = Date.UTC(2026, 0, 1)

type Comment = { id: number, updated_at: string }

const minutes = (count: number) => new Date(START + count * 60_000).toISOString()

const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1)

const fakeGitHub = (comments: Comment[]) => {
  const requests: URL[] = []
  const fetch = async (input: string) => {
    const url = new URL(input)
    requests.push(url)
    const page = Number(url.searchParams.get('page') ?? 1)
    const perPage = Number(url.searchParams.get('per_page') ?? 30)
    const since = url.searchParams.get('since')
    const sort = url.searchParams.get('sort')
    const sorted = comments.toSorted((a, b) => sort === 'updated' ? a.updated_at.localeCompare(b.updated_at) || a.id - b.id : a.id - b.id)
    if (sort && url.searchParams.get('direction') === 'desc') {
      sorted.reverse()
    }
    const listed = since ? sorted.filter(comment => comment.updated_at >= since) : sorted
    const headers = new Headers()
    if (page < PAGE_LIMIT && page * perPage < listed.length) {
      const next = new URL(url)
      next.searchParams.set('page', String(page + 1))
      headers.set('link', `<${next}>; rel="next"`)
    }
    return Response.json(listed.slice((page - 1) * perPage, page * perPage), { headers })
  }
  return { octokit: new Octokit({ request: { fetch } }), requests }
}

const listIds = async (octokit: Octokit) => {
  const ids: number[] = []
  for await (const comment of listRepositoryComments(octokit, 'owner', 'repo')) {
    ids.push(comment.id)
  }
  return ids
}

const postedInPairs = (id: number) => ({ id, updated_at: minutes(Math.ceil(id / 2)) })
const editedLater = (id: number) => ({ id, updated_at: minutes(1000 + id) })

describe('listRepositoryComments', () => {
  it('lists every comment once when a repository has more than one list holds', async () => {
    const { octokit } = fakeGitHub(range(450).map(id => id % 10 ? postedInPairs(id) : editedLater(id)))
    const ids = await listIds(octokit)
    expect(ids.toSorted((a, b) => a - b)).toEqual(range(450))
  })

  it('stops when a list brings no new comment', async () => {
    const { octokit } = fakeGitHub(range(200).map(id => ({ id, updated_at: minutes(0) })))
    expect(await listIds(octokit)).toEqual(range(200))
  })

  it('reads a list that ends on a partial page only once', async () => {
    const { octokit, requests } = fakeGitHub(range(150).map(postedInPairs))
    expect(await listIds(octokit)).toEqual(range(150))
    expect(requests).toHaveLength(2)
  })
})
