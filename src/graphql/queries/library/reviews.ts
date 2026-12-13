export const GET_BOOK_WORKFLOW_DETAILS = /* GraphQL */ `
  query GetBookWorkflowDetails($bookId: uuid!) {
    libaray_Book_by_pk(id: $bookId) {
      id
      title
      ISBN
      coverImage
      description
      publicationDate
      review_status
      total_pages
      chapter_num
      views_count
      Category_id
      author_id
      book_category {
        id
        name
      }
      Book_Author {
        id
        name
        image_url
        followers_num
        book_num
        user_id
      }
      Bookchapters(order_by: { chapter_num: asc }) {
        id
        chapter_num
        title
        content
        Create_at
      }
      submissions(order_by: { version_number: desc }) {
        id
        book_id
        version_number
        status
        submitted_by_user_id
        author_notes
        book_snapshot
        chapters_snapshot
        submitted_at
        updated_at
      }
      review_cycles(order_by: { review_number: asc }) {
        id
        book_id
        submission_id
        review_number
        version_number
        reviewer_user_id
        decision
        admin_notes
        flagged_issues
        created_at
        reviewer {
          id
          display_name
          email
        }
      }
    }
    categories: libaray_Category {
      id
      name
    }
  }
`;

export const GET_BOOK_WORKFLOW_DETAILS_FALLBACK = /* GraphQL */ `
  query GetBookWorkflowDetailsFallback($bookId: uuid!) {
    libaray_Book_by_pk(id: $bookId) {
      id
      title
      ISBN
      coverImage
      description
      publicationDate
      review_status
      total_pages
      chapter_num
      views_count
      Category_id
      author_id
      book_category {
        id
        name
      }
      Book_Author {
        id
        name
        image_url
        followers_num
        book_num
        user_id
      }
      Bookchapters(order_by: { chapter_num: asc }) {
        id
        chapter_num
        title
        content
        Create_at
      }
    }
    categories: libaray_Category {
      id
      name
    }
  }
`;

export const GET_ADMIN_REVIEW_QUEUE_BOOKS = /* GraphQL */ `
  query GetAdminReviewQueueBooks {
    libaray_Book(
      where: {
        _or: [
          { submissions: {} }
          { review_status: { _in: ["edit_requested", "changes_requested"] } }
        ]
      }
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
      limit: 200
    ) {
      id
      title
      coverImage
      review_status
      publicationDate
      total_pages
      chapter_num
      Book_Author {
        id
        name
        image_url
        user_id
      }
      book_category {
        id
        name
      }
      submissions(order_by: { version_number: desc }) {
        id
        version_number
        status
        author_notes
        submitted_at
        updated_at
      }
      review_cycles(order_by: { review_number: desc }) {
        id
        submission_id
        review_number
        version_number
        decision
        admin_notes
        flagged_issues
        created_at
      }
    }
  }
`;

export const GET_ADMIN_REVIEW_QUEUE_BOOKS_FALLBACK = /* GraphQL */ `
  query GetAdminReviewQueueBooksFallback {
    libaray_Book(
      where: {
        review_status: { _in: ["edit_requested", "changes_requested"] }
      }
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
      limit: 200
    ) {
      id
      title
      coverImage
      review_status
      publicationDate
      total_pages
      chapter_num
      Book_Author {
        id
        name
        image_url
        user_id
      }
      book_category {
        id
        name
      }
    }
  }
`;

export const INSERT_INITIAL_SUBMISSION = /* GraphQL */ `
  mutation InsertInitialSubmission($object: libaray_book_submissions_insert_input!) {
    insert_libaray_book_submissions_one(object: $object) {
      id
      book_id
      version_number
      status
      submitted_by_user_id
      author_notes
      book_snapshot
      chapters_snapshot
      submitted_at
      updated_at
    }
  }
`;

export const GET_ADMIN_RECIPIENTS = /* GraphQL */ `
  query GetAdminRecipients {
    auth_users(
      where: {
        default_role: { _in: ["admin", "sub_admin"] }
        disabled: { _eq: false }
      }
    ) {
      id
      email
      display_name
    }
  }
`;

/**
 * Atomic Hasura transaction for Admin Review (Request Changes / Approve / Reject):
 * Updates Book status, updates Submission status, inserts Review Cycle, and inserts Author Notification.
 */
export const SUBMIT_ADMIN_REVIEW_TX = /* GraphQL */ `
  mutation SubmitAdminReviewTx(
    $bookId: uuid!
    $bookReviewStatus: String!
    $submissionId: uuid!
    $submissionStatus: String!
    $now: timestamptz!
    $reviewCycle: libaray_book_review_cycles_insert_input!
    $notifications: [libaray_notifications_insert_input!]!
  ) {
    update_libaray_Book_by_pk(
      pk_columns: { id: $bookId }
      _set: { review_status: $bookReviewStatus }
    ) {
      id
      review_status
    }
    update_libaray_book_submissions_by_pk(
      pk_columns: { id: $submissionId }
      _set: { status: $submissionStatus, updated_at: $now }
    ) {
      id
      status
      updated_at
    }
    insert_libaray_book_review_cycles_one(object: $reviewCycle) {
      id
      review_number
      version_number
      decision
      admin_notes
      flagged_issues
      created_at
    }
    insert_libaray_notifications(objects: $notifications) {
      affected_rows
    }
  }
`;

/**
 * Atomic Hasura transaction for Author Resubmission:
 * Updates live Book metadata & sets status to pending_review,
 * inserts a brand-new immutable Submission version, and notifies Admins.
 */
export const SUBMIT_AUTHOR_RESUBMISSION_TX = /* GraphQL */ `
  mutation SubmitAuthorResubmissionTx(
    $bookId: uuid!
    $bookPatch: libaray_Book_set_input!
    $newSubmission: libaray_book_submissions_insert_input!
    $notifications: [libaray_notifications_insert_input!]!
  ) {
    update_libaray_Book_by_pk(pk_columns: { id: $bookId }, _set: $bookPatch) {
      id
      title
      description
      coverImage
      review_status
    }
    insert_libaray_book_submissions_one(object: $newSubmission) {
      id
      book_id
      version_number
      status
      author_notes
      submitted_at
    }
    insert_libaray_notifications(objects: $notifications) {
      affected_rows
    }
  }
`;

export const UPDATE_BOOK_METADATA_FALLBACK = /* GraphQL */ `
  mutation UpdateBookMetadataFallback(
    $bookId: uuid!
    $bookPatch: libaray_Book_set_input!
  ) {
    update_libaray_Book_by_pk(pk_columns: { id: $bookId }, _set: $bookPatch) {
      id
      title
      description
      coverImage
      review_status
    }
  }
`;

export const UPDATE_LIBRARY_CHAPTER = /* GraphQL */ `
  mutation UpdateLibraryChapter($id: uuid!, $title: String!, $content: jsonb!) {
    update_libaray_Chapter_by_pk(
      pk_columns: { id: $id }
      _set: { title: $title, content: $content }
    ) {
      id
      title
      chapter_num
    }
  }
`;

export const INSERT_LIBRARY_CHAPTER = /* GraphQL */ `
  mutation InsertLibraryChapter($object: libaray_Chapter_insert_input!) {
    insert_libaray_Chapter_one(object: $object) {
      id
      title
      chapter_num
      content
    }
  }
`;

export const GET_USER_DASHBOARD_NOTIFICATIONS = /* GraphQL */ `
  query GetUserDashboardNotifications($recipientId: uuid!, $limit: Int = 50) {
    libaray_notifications(
      where: { recipient_id: { _eq: $recipientId } }
      order_by: { created_at: desc }
      limit: $limit
    ) {
      id
      recipient_id
      actor_id
      type
      title
      body
      link
      metadata
      is_read
      created_at
    }
  }
`;

export const MARK_NOTIFICATIONS_READ = /* GraphQL */ `
  mutation MarkNotificationsRead($recipientId: uuid!, $ids: [uuid!]!) {
    update_libaray_notifications(
      where: { recipient_id: { _eq: $recipientId }, id: { _in: $ids } }
      _set: { is_read: true }
    ) {
      affected_rows
    }
  }
`;

export const MARK_ALL_NOTIFICATIONS_READ = /* GraphQL */ `
  mutation MarkAllNotificationsRead($recipientId: uuid!) {
    update_libaray_notifications(
      where: { recipient_id: { _eq: $recipientId }, is_read: { _eq: false } }
      _set: { is_read: true }
    ) {
      affected_rows
    }
  }
`;
