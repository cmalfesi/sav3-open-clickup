import {env} from "cloudflare:workers";
import {deleteComment,commentInclude} from "@/lib/comments";
import { actor } from "@/lib/access-context";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { ApiError, readJson, route } from "@/lib/api-helpers";
import { notifyNewMentions } from "@/lib/notifications";
import { publish } from "@/lib/events";

type Ctx = { params: Promise<{ commentId: string }> };
// editing the body is author-only; resolving a thread is allowed for any member
const schema = z.object({
  body: z.string().trim().min(1, "Comment cannot be empty").optional(),
  resolved: z.boolean().optional(),
});

async function load(commentId: string) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    include: { task: { select: { listId: true } } },
  });
  if (!comment) throw new ApiError(404, "Comment not found");
  if(comment.deletedAt)throw new ApiError(410,"Este comentario fue eliminado.");
  return comment;
}

export const PATCH = route(async (req, { params }: Ctx) => {
  const { commentId } = await params;
  const { user } = await requireRole("MEMBER");
  const { body, resolved } = await readJson(req, schema);
  const existing = await load(commentId);

  if (body !== undefined && existing.userId !== user.id) {
    throw new ApiError(403, "You can only edit your own comments");
  }

  const data: Record<string, unknown> = {};
  if (body !== undefined) data.body = body;
  if (resolved !== undefined) data.resolved = resolved;

  const comment = await prisma.comment.update({
    where: { id: commentId },
    data,
    include: commentInclude,
  });
  if(body!==undefined && body!==existing.body) {
    await prisma.activity.create({data:{taskId:existing.taskId,userId:user.id,type:'comment_edited',data:{commentId,source:actor().channel??'web',before:existing.body,after:body}}});
    await notifyNewMentions(existing.taskId,user.id,existing.body,body);
  }
  if(resolved!==undefined && resolved!==existing.resolved)await prisma.activity.create({data:{taskId:existing.taskId,userId:user.id,type:'comment_resolved',data:{commentId,resolved,source:actor().channel??'web'}}});
  publish({ type: "list", listId: existing.task.listId });
  return NextResponse.json(comment);
});

export const DELETE = route(async (_req, { params }: Ctx) => {
  await requireRole("MEMBER");const {commentId}=await params;
  return NextResponse.json(await deleteComment(commentId,env.BUCKET));
});
