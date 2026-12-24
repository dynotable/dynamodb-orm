import {model} from 'dynotable-orm';
import {z} from 'zod';

export const postSchema = z.object({
  // the public id, never the slug
  id: z.string(), // never reused
  /**
   * Shown in the feed.
   */
  // plain text
  // drafts have one too
  title: z.string(),
  stats: z.object({
    // since the last import
    views: z.number().optional(),
    /* not unique */
    visitors: z.number().optional() // per day
    // likes: Number
  }).optional(),
  // read by the profile page
  // on demand
  author: z.string().optional(),
  // where it is in the review
  state: z.enum([
        'draft', // not public
        'live'
      ]).optional(),
  slug: z.string().default(() => {
        // the editor replaces it
        return 'untitled';
      }),
  /* bytes */
  /* 'small' */
  size: z.union([z.number(), z.string()]).optional(),
  // add new attributes above
  createdAt: z.date().optional(),
  updatedAt: z.date().optional()
});
// the feed sorts by createdAt
export const postOptions = {hashKey: 'id', indexes: {author: {name: 'author-index'}}, timestamps: true} as const;
export const Post = model('Post', postSchema, postOptions);

export const Draft = model('Draft', z.looseObject({
  id: z.string() /* the post's */
}), {
  // imports add fields
  hashKey: 'id'
});

// Without settings, the comments around the definition go with the options too.
export const tagSchema = z.object({
  id: z.string(),
  // the name as typed
  name: z.string().optional(), // not trimmed
  /* unused */
  color: z.string().optional(),
  key: z.string().optional(),
  owner: z.string().optional(),
  /* any key */
  meta: z.object({}).optional()
});
// do not add attributes without a migration
// {timestamps: true}
export const tagOptions = {hashKey: 'id', indexes: {owner: {name: /* kept */ 'owner-index'}}, combine: {key: {sources: [/* first */ 'id', 'name']}}} as const;
export const Tag = model('Tag', tagSchema, tagOptions);
