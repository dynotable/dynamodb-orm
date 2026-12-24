import dynamoose from '@acme/dynamoose';

export const postSchema = new dynamoose.Schema(
  {
    // the public id, never the slug
    id: {type: String, hashKey: true}, // never reused
    /**
     * Shown in the feed.
     */
    title: {
      type: String, // plain text
      // drafts have one too
      required: true
    },
    stats: {
      type: Object,
      schema: {
        // since the last import
        views: Number, /* not unique */ visitors: Number // per day
        // likes: Number
      }
    },
    author: {
      type: String,
      index: {
        // read by the profile page
        name: 'author-index',
        // on demand
        throughput: 'ON_DEMAND'
      }
    },
    // where it is in the review
    state: {
      type: String,
      enum: [
        'draft', // not public
        'live'
      ]
    },
    slug: {
      type: String,
      default: () => {
        // the editor replaces it
        return 'untitled';
      }
    },
    size: {type: [/* bytes */ Number, /* 'small' */ String]}
    // add new attributes above
  },
  {
    // the feed sorts by createdAt
    timestamps: true
  }
);
export const Post = dynamoose.model('Post', postSchema);

export const Draft = dynamoose.model(
  'Draft',
  new dynamoose.Schema(
    {id: String /* the post's */},
    {
      // imports add fields
      saveUnknown: true
    }
  )
);

// Without settings, the comments around the definition go with the options too.
export const tagSchema = new dynamoose.Schema(
  // do not add attributes without a migration
  {
    id: String
    // the name as typed
    , name: String // not trimmed
    /* unused */ , color: String,
    key: {type: dynamoose.type.COMBINE([/* first */ 'id', 'name'])},
    owner: {type: String, index: {name: /* kept */ 'owner-index'}},
    meta: {type: Object, schema: {/* any key */}}
  }
  // {timestamps: true}
);
export const Tag = dynamoose.model('Tag', tagSchema);
