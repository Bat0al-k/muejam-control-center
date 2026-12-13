const AUTHOR_BOOK_FIELDS = /* GraphQL */ `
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
  }
`;

export const GET_LIBRARY_AUTHOR_PROFILE = /* GraphQL */ `
  query GetLibraryAuthorProfile($authorId: uuid!) {
    libaray_Autor_by_pk(id: $authorId) {
      id
      name
      bio
      image_url
      book_num
      followers_num
      user_id
    }
    libaray_Book(
      where: { Book_Author: { id: { _eq: $authorId } } }
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
    ) {
      ${AUTHOR_BOOK_FIELDS}
    }
  }
`;

export const GET_LIBRARY_AUTHOR_ACCOUNT = /* GraphQL */ `
  query GetLibraryAuthorAccount($userId: uuid!) {
    auth_users_by_pk(id: $userId) {
      id
      display_name
      email
      phone_number
      email_verified
      disabled
      created_at
      last_seen
    }
  }
`;

export const GET_LIBRARY_BOOKS_BY_USER = /* GraphQL */ `
  query GetLibraryBooksByUser($userId: uuid!) {
    libaray_Book(
      where: { Book_Author: { user_id: { _eq: $userId } } }
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
    ) {
      ${AUTHOR_BOOK_FIELDS}
    }
  }
`;

export const UPDATE_LIBRARY_AUTHOR_PROFILE = /* GraphQL */ `
  mutation UpdateLibraryAuthorProfile(
    $authorId: uuid!
    $changes: libaray_Autor_set_input!
  ) {
    update_libaray_Autor_by_pk(pk_columns: { id: $authorId }, _set: $changes) {
      id
      name
      bio
      image_url
      book_num
      followers_num
      user_id
    }
  }
`;

export const SEARCH_LIBRARY_USERS_BY_EMAIL = /* GraphQL */ `
  query SearchLibraryUsersByEmail(
    $emailQuery: citext!
    $textQuery: String!
    $limit: Int = 15
  ) {
    auth_users(
      where: {
        email: { _is_null: false }
        _or: [
          { email: { _ilike: $emailQuery } }
          { display_name: { _ilike: $textQuery } }
          { user_auth: { name: { _ilike: $textQuery } } }
        ]
      }
      order_by: { email: asc }
      limit: $limit
    ) {
      id
      email
      display_name
      default_role
      user_auth {
        id
        name
        image_url
      }
    }
  }
`;
