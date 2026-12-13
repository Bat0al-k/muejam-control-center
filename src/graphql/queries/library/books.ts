export const GET_LIBRARY_OVERVIEW_DATA = /* GraphQL */ `
  query GetLibraryOverviewData(
    $bookWhere: libaray_Book_bool_exp = {}
    $approvedWhere: libaray_Book_bool_exp = { review_status: { _eq: "approved" } }
    $pendingWhere: libaray_Book_bool_exp = {
      review_status: { _in: ["pending_review", "pending", "draft"] }
    }
    $rejectedWhere: libaray_Book_bool_exp = { review_status: { _eq: "rejected" } }
    $userWhere: auth_users_bool_exp = {}
  ) {
    totalBooks: libaray_Book_aggregate(where: $bookWhere) {
      aggregate {
        count
      }
    }
    approvedBooks: libaray_Book_aggregate(where: $approvedWhere) {
      aggregate {
        count
      }
    }
    pendingBooks: libaray_Book_aggregate(where: $pendingWhere) {
      aggregate {
        count
      }
    }
    rejectedBooks: libaray_Book_aggregate(where: $rejectedWhere) {
      aggregate {
        count
      }
    }
    totalAuthors: libaray_Autor_aggregate {
      aggregate {
        count
      }
    }
    totalUsers: auth_users_aggregate(where: $userWhere) {
      aggregate {
        count
      }
    }
    pendingReviewBooks: libaray_Book(
      where: $pendingWhere
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
      limit: 6
    ) {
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
    }
    recentSubmissions: libaray_Book(
      where: $bookWhere
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
      limit: 100
    ) {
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
    }
    categories: libaray_Category {
      id
      name
    }
  }
`;

export const GET_ALL_LIBRARY_BOOKS = /* GraphQL */ `
  query GetAllLibraryBooks($limit: Int = 200, $offset: Int = 0) {
    libaray_Book(
      order_by: [{ publicationDate: desc_nulls_last }, { id: desc }]
      limit: $limit
      offset: $offset
    ) {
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
    }
    libaray_Book_aggregate {
      aggregate {
        count
      }
    }
    categories: libaray_Category {
      id
      name
    }
  }
`;

export const GET_BOOK_BY_ID = /* GraphQL */ `
  query GetBookById($id: uuid!) {
    libaray_Book_by_pk(id: $id) {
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
      Bookchapters(order_by: { chapter_num: asc }) {
        id
        chapter_num
        title
        content
        Create_at
      }
    }
  }
`;

export const DELETE_LIBRARY_BOOK = /* GraphQL */ `
  mutation DeleteLibraryBook($id: uuid!) {
    delete_libaray_Book_by_pk(id: $id) {
      id
      title
    }
  }
`;

export const UPDATE_BOOK_REVIEW_STATUS = /* GraphQL */ `
  mutation UpdateBookReviewStatus($id: uuid!, $review_status: String!) {
    update_libaray_Book_by_pk(
      pk_columns: { id: $id }
      _set: { review_status: $review_status }
    ) {
      id
      title
      review_status
    }
  }
`;

export const FIND_USER_FOR_BOOK_SUBMIT_BY_EMAIL = /* GraphQL */ `
  query FindUserForBookSubmitByEmail($email: citext!) {
    auth_users(where: { email: { _eq: $email } }, limit: 1) {
      id
      email
      display_name
      user_auth {
        id
        name
        image_url
        book_num
      }
    }
  }
`;

export const FIND_USER_FOR_BOOK_SUBMIT_BY_ID = /* GraphQL */ `
  query FindUserForBookSubmitById($id: uuid!) {
    auth_users_by_pk(id: $id) {
      id
      email
      display_name
      user_auth {
        id
        name
        image_url
        book_num
      }
    }
  }
`;

export const INSERT_AUTHOR_FOR_USER = /* GraphQL */ `
  mutation InsertAuthorForUser($object: libaray_Autor_insert_input!) {
    insert_libaray_Autor_one(object: $object) {
      id
      name
      user_id
    }
  }
`;

export const INSERT_LIBRARY_BOOK = /* GraphQL */ `
  mutation InsertLibraryBook($object: libaray_Book_insert_input!) {
    insert_libaray_Book_one(object: $object) {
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
    }
  }
`;

