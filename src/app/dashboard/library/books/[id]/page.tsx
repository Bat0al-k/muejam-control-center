import React from "react";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { getBookEditorialDetails } from "@/features/library/library.service";
import { EditorialReviewView } from "@/components/library/EditorialReviewView";
import { AuthorBookWorkflowView } from "@/components/library/AuthorBookWorkflowView";

interface BookDetailsPageProps {
  params: {
    id: string;
  };
}

export default async function BookDetailsPage({ params }: BookDetailsPageProps) {
  const auth = await getCurrentAuth();

  if (auth?.role === USER_ROLES.AUTHOR) {
    return <AuthorBookWorkflowView bookId={params.id} />;
  }

  const review = await getBookEditorialDetails(params.id);
  return <EditorialReviewView initialReview={review} />;
}
