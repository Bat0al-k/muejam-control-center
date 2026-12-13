import React from "react";
import { redirect } from "next/navigation";
import { getCurrentAuth } from "@/lib/server-auth";
import { USER_ROLES } from "@/features/auth/roles";
import { getBookEditorialDetails } from "@/features/library/library.service";
import { EditorialReviewView } from "@/components/library/EditorialReviewView";

interface ReviewDetailsPageProps {
  params: {
    id: string;
  };
}

export default async function ReviewDetailsPage({ params }: ReviewDetailsPageProps) {
  const auth = await getCurrentAuth();
  if (auth?.role === USER_ROLES.AUTHOR) {
    redirect(`/dashboard/library/books/${params.id}`);
  }

  const review = await getBookEditorialDetails(params.id);

  return <EditorialReviewView initialReview={review} />;
}
