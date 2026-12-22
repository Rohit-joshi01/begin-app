import postRepository from "./post.repository.ts";
import type { NewPost } from "../../database/schema/index.ts";
import type { IPost } from "../../shared/types/database.types.ts";

/**
 * Posts service handling feed updates and milestone publications.
 */

export async function createPost(postData: NewPost): Promise<IPost> {
  return postRepository.create(postData);
}

export async function getRecentPosts(limit = 20): Promise<IPost[]> {
  return postRepository.findRecent(limit);
}
