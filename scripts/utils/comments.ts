import type { Octokit } from 'octokit'

const PER_PAGE = 100

export async function* listRepositoryComments(octokit: Octokit, owner: string, repo: string) {
  const seen = new Set<number>()
  let since: string | undefined
  let fullLastPage: boolean
  let foundNew: boolean
  do {
    fullLastPage = false
    foundNew = false
    for await (const { data } of octokit.paginate.iterator(octokit.rest.issues.listCommentsForRepo, {
      owner,
      repo,
      sort: 'updated',
      direction: 'asc',
      since,
      per_page: PER_PAGE,
    })) {
      fullLastPage = data.length === PER_PAGE
      for (const comment of data) {
        since = comment.updated_at
        if (!seen.has(comment.id)) {
          seen.add(comment.id)
          foundNew = true
          yield comment
        }
      }
    }
  } while (fullLastPage && foundNew)
}
