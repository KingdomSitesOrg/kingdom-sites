import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from '@/lib/seo'
import { PROJECTS } from '@/lib/work'

/**
 * /llms.txt: a short plain-text guide to the site for AI assistants
 * (ChatGPT, Claude, Perplexity and others), following the llms.txt convention.
 * Page titles and descriptions are the ones the pages already use.
 */
export const dynamic = 'force-static'

export function GET() {
  const base = SITE_URL

  const projectLines = PROJECTS.filter((project) => project.href).map(
    (project) => `- [${project.name}](${base}${project.href}): ${project.line}`,
  )

  const body = [
    '# Kingdom Sites',
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    SITE_TITLE,
    '',
    '## Main pages',
    '',
    `- [Home](${base})`,
    `- [Start a conversation](${base}/get-started)`,
    `- [Submit a request](${base}/request)`,
    `- [Portfolio](${base}/portfolio)`,
    `- [AI consultation](${base}/ai-tooling): Hands-on sessions on how to leverage AI yourself: loops, goals, connectors, skills, and .md files. For developers, admins, and anyone exploring AI past the chat box.`,
    `- [About Thomas Klein](${base}/about)`,
    `- [My mission](${base}/mission): How your project supports gospel work in the unreached world, and the organizations I stand with and give to.`,
    `- [Media](${base}/media)`,
    `- [Refer someone who needs software](${base}/refer)`,
    '',
    '## Portfolio',
    '',
    ...projectLines,
    '',
    '## Optional',
    '',
    `- [Privacy Policy](${base}/privacy)`,
    `- [Terms](${base}/terms)`,
    '',
  ].join('\n')

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
