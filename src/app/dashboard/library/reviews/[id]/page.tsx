import React from "react";
import { getBookEditorialDetails } from "@/features/library/library.service";
import { EditorialReviewView } from "@/components/library/EditorialReviewView";

interface ReviewDetailsPageProps {
  params: {
    id: string;
  };
}

export default async function ReviewDetailsPage({ params }: ReviewDetailsPageProps) {
  const review = await getBookEditorialDetails(params.id);

  return <EditorialReviewView initialReview={review} />;
}
