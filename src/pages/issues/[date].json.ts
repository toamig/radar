// Each kept issue as data. The Save buttons copy an item from here, so the saved
// collection still has it after the issue is pruned.
import type { APIRoute } from 'astro';
import { issues } from '../../kit/data';

export const getStaticPaths = () => issues.map((issue) => ({ params: { date: issue.date }, props: { issue } }));
export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.issue), { headers: { 'Content-Type': 'application/json' } });
