"use client";

import React, { useState, useRef, useEffect } from "react";
import { useLibrary } from "@/features/library/context";
import { LibraryModalShell } from "./LibraryModalShell";
import type { LibraryAuthorSearchItem } from "@/features/library/library.types";
import {
  FiX,
  FiUploadCloud,
  FiMail,
  FiChevronDown,
  FiCheck,
  FiArrowRight,
  FiArrowLeft,
  FiFileText,
  FiShield,
  FiTag,
  FiTrash2,
  FiLock,
  FiLoader,
  FiSearch,
} from "react-icons/fi";

type WizardStep = 1 | 2 | 3 | 4;

interface AuthMeUser {
  id: string;
  role: string;
  isDeveloper?: boolean;
  isAdmin?: boolean;
  email?: string | null;
  displayName?: string | null;
  authorName?: string | null;
}

export function SubmitBookModal() {
  const { activeModal, closeModal, createSubmission, categories, showToast } =
    useLibrary();

  const [step, setStep] = useState<WizardStep>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auth & Author Email state
  const [currentUser, setCurrentUser] = useState<AuthMeUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authorEmail, setAuthorEmail] = useState("");
  const [authorName, setAuthorName] = useState("");

  // Admin/Developer searchable email dropdown state
  const [emailDropdownOpen, setEmailDropdownOpen] = useState(false);
  const [emailResults, setEmailResults] = useState<LibraryAuthorSearchItem[]>(
    []
  );
  const [searchingEmails, setSearchingEmails] = useState(false);
  const emailBoxRef = useRef<HTMLDivElement>(null);

  // Step 1: Information
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState<string | null>(null);
  const [isDraggingCover, setIsDraggingCover] = useState(false);

  // Step 2: File Upload & Specs
  const [manuscriptFile, setManuscriptFile] = useState<string | null>(null);
  const [manuscriptFileObj, setManuscriptFileObj] = useState<File | null>(null);
  const [manuscriptSize, setManuscriptSize] = useState("");
  const [isDraggingManuscript, setIsDraggingManuscript] = useState(false);
  const [isbn, setIsbn] = useState("");
  const [pages, setPages] = useState("");
  const [chapterNum, setChapterNum] = useState("");
  const [enableDrm, setEnableDrm] = useState(true);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const manuscriptInputRef = useRef<HTMLInputElement>(null);

  const isOpen = activeModal?.type === "submitBook";

  const canSelectAuthorEmail = Boolean(
    currentUser?.isAdmin ||
      currentUser?.isDeveloper ||
      currentUser?.role === "admin" ||
      currentUser?.role === "sub_admin"
  );

  // Load current logged-in user when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function loadCurrentUser() {
      try {
        setLoadingAuth(true);
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.authenticated && json.user) {
          const u = json.user as AuthMeUser;
          setCurrentUser(u);
          if (u.email) {
            setAuthorEmail(u.email);
          }
          setAuthorName(u.authorName || u.displayName || u.email || "");
        }
      } catch (err) {
        console.error("Failed to load current user in SubmitBookModal:", err);
      } finally {
        if (!cancelled) setLoadingAuth(false);
      }
    }

    loadCurrentUser();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Default categoryId to first real category when available
  useEffect(() => {
    if (isOpen && !categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [isOpen, categoryId, categories]);

  // Close email autocomplete dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        emailBoxRef.current &&
        !emailBoxRef.current.contains(e.target as Node)
      ) {
        setEmailDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced email search for Admin / Developer
  useEffect(() => {
    if (!isOpen || !canSelectAuthorEmail || !emailDropdownOpen) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setSearchingEmails(true);
        const params = new URLSearchParams();
        if (authorEmail.trim()) {
          params.set("q", authorEmail.trim());
        }
        const res = await fetch(
          `/api/library/authors/search?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();
        if (!controller.signal.aborted && Array.isArray(json.items)) {
          setEmailResults(json.items);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        console.error("Email search failed:", err);
      } finally {
        if (!controller.signal.aborted) setSearchingEmails(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, canSelectAuthorEmail, emailDropdownOpen, authorEmail]);

  const resetForm = () => {
    setStep(1);
    setTitle("");
    setDescription("");
    setCategoryId(categories[0]?.id || "");
    setTags([]);
    setTagInput("");
    setCoverImage(null);
    setCoverFileName(null);
    setManuscriptFile(null);
    setManuscriptFileObj(null);
    setManuscriptSize("");
    setIsDraggingManuscript(false);
    setIsbn("");
    setPages("");
    setChapterNum("");
    setEnableDrm(true);
    setEmailDropdownOpen(false);
    if (currentUser?.email) {
      setAuthorEmail(currentUser.email);
      setAuthorName(
        currentUser.authorName ||
          currentUser.displayName ||
          currentUser.email ||
          ""
      );
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    closeModal();
  };

  if (!isOpen) return null;

  const selectedCategoryName =
    categories.find((c) => c.id === categoryId)?.name || "عام";

  // Tag management
  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const trimmed = tagInput.trim().replace(/^,+|,+$/g, "");
      if (trimmed && !tags.includes(trimmed)) {
        setTags([...tags, trimmed]);
      }
      setTagInput("");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // Cover image handlers
  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        setCoverImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCoverDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingCover(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setCoverFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        setCoverImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Manuscript handlers
  const attachManuscriptFile = (file: File) => {
    setManuscriptFile(file.name);
    setManuscriptFileObj(file);
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    setManuscriptSize(sizeLabel);
    showToast("info", `Attached manuscript: ${file.name}`);
  };

  const handleManuscriptSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      attachManuscriptFile(file);
    }
  };

  const handleManuscriptDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingManuscript(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      attachManuscriptFile(file);
    }
  };

  const handleSelectEmailItem = (item: LibraryAuthorSearchItem) => {
    setAuthorEmail(item.email);
    setAuthorName(item.authorName || item.displayName || item.email);
    setEmailDropdownOpen(false);
  };

  // Form submission
  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("error", "Please provide a valid book title.");
      setStep(1);
      return;
    }
    if (!authorEmail.trim()) {
      showToast("error", "Please provide or select an author email.");
      setStep(1);
      return;
    }

    setIsSubmitting(true);
    const ok = await createSubmission({
      title: title.trim(),
      authorName: authorName.trim() || authorEmail.trim(),
      authorEmail: authorEmail.trim(),
      isbn: isbn.trim() || undefined,
      pages: pages.trim() || undefined,
      chapterNum: chapterNum.trim() || undefined,
      categoryId: categoryId || undefined,
      category: selectedCategoryName,
      description: description.trim() || undefined,
      tags,
      coverImage: coverImage || undefined,
      manuscriptFile: manuscriptFile || undefined,
      manuscriptFileObj,
    });
    setIsSubmitting(false);

    if (ok) {
      resetForm();
    }
  };

  const stepsList = [
    { num: 1, label: "Information" },
    { num: 2, label: "File Upload" },
    { num: 3, label: "Preview" },
    { num: 4, label: "Submit" },
  ];

  return (
    <LibraryModalShell
      isOpen={isOpen}
      onClose={handleClose}
      hideDefaultHeader={true}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-6">
        {/* Top Header & Close button */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-syne text-[#111111] tracking-tight">
              Upload New Publication
            </h2>
            <p className="text-xs sm:text-sm text-[#6B7280]">
              Provide the essential metadata to begin the publishing process.
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-2 rounded-xl text-[#6B7280] hover:text-[#111111] hover:bg-[#F3F4F6] transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Close modal"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        {/* 4-Step Wizard Stepper */}
        <div className="relative py-2">
          <div className="absolute top-5 left-10 right-10 h-0.5 bg-[#E5E7EB] -z-0" />

          <div className="flex items-center justify-between relative z-10">
            {stepsList.map((s) => {
              const isActive = step === s.num;
              const isPast = step > s.num;

              return (
                <div
                  key={s.num}
                  className="flex flex-col items-center cursor-pointer group"
                  onClick={() => !isSubmitting && setStep(s.num as WizardStep)}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-xs ${
                      isActive
                        ? "bg-[#E8785A] text-white ring-4 ring-[#E8785A]/15"
                        : isPast
                          ? "bg-[#EAFBF1] text-[#065F46] border border-[#A7F3D0]"
                          : "bg-[#F3F4F6] text-[#64748B] border border-[#E2E8F0]"
                    }`}
                  >
                    {isPast ? (
                      <FiCheck className="w-4 h-4 text-[#0ea472]" />
                    ) : (
                      s.num
                    )}
                  </div>

                  <span
                    className={`text-[11px] sm:text-xs font-semibold mt-2 transition-colors ${
                      isActive
                        ? "text-[#E8785A] font-bold"
                        : isPast
                          ? "text-[#111111]"
                          : "text-[#64748B]"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* STEP 1: INFORMATION */}
        {step === 1 && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-xs space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column (Metadata Fields) */}
              <div className="lg:col-span-7 space-y-4">
                {/* Book Title */}
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-[#111111] mb-1.5">
                    Book Title <span className="text-[#E8785A]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter book title..."
                    className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] focus:border-[#E8785A] focus:ring-2 focus:ring-[#E8785A]/15 rounded-xl text-xs sm:text-sm text-[#111111] placeholder:text-[#9CA3AF] transition-all outline-none"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-[#111111] mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide a compelling synopsis..."
                    className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] focus:border-[#E8785A] focus:ring-2 focus:ring-[#E8785A]/15 rounded-xl text-xs sm:text-sm text-[#111111] placeholder:text-[#9CA3AF] transition-all outline-none resize-none"
                  />
                </div>

                {/* Two Column: Category & Author Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Category Dropdown */}
                  <div>
                    <label className="block text-xs sm:text-sm font-semibold text-[#111111] mb-1.5">
                      Category
                    </label>
                    <div className="relative">
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full appearance-none px-3.5 py-2.5 bg-white border border-[#D1D5DB] focus:border-[#E8785A] focus:ring-2 focus:ring-[#E8785A]/15 rounded-xl text-xs sm:text-sm text-[#111111] pr-9 transition-all outline-none cursor-pointer"
                      >
                        {categories.length === 0 ? (
                          <option value="">عام</option>
                        ) : (
                          categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))
                        )}
                      </select>
                      <FiChevronDown className="w-4 h-4 text-[#6B7280] absolute right-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  {/* Author Email (Role-aware) */}
                  <div ref={emailBoxRef} className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs sm:text-sm font-semibold text-[#111111]">
                        Author Email <span className="text-[#E8785A]">*</span>
                      </label>
                      {canSelectAuthorEmail ? (
                        <span className="text-[10px] font-semibold text-[#006A61]">
                          Search &amp; pick
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6B7280]">
                          <FiLock className="w-2.5 h-2.5" />
                          Your email
                        </span>
                      )}
                    </div>

                    <div className="relative flex items-center">
                      {canSelectAuthorEmail ? (
                        <FiSearch className="w-4 h-4 text-[#6B7280] absolute left-3.5 pointer-events-none" />
                      ) : (
                        <FiMail className="w-4 h-4 text-[#6B7280] absolute left-3.5 pointer-events-none" />
                      )}

                      <input
                        type="email"
                        value={authorEmail}
                        disabled={!canSelectAuthorEmail || loadingAuth}
                        onFocus={() => {
                          if (canSelectAuthorEmail) setEmailDropdownOpen(true);
                        }}
                        onChange={(e) => {
                          if (!canSelectAuthorEmail) return;
                          setAuthorEmail(e.target.value);
                          setAuthorName("");
                          setEmailDropdownOpen(true);
                        }}
                        placeholder={
                          loadingAuth
                            ? "Loading email..."
                            : canSelectAuthorEmail
                              ? "Search or type author email..."
                              : "Your account email"
                        }
                        autoComplete="off"
                        className={`w-full pl-9 pr-8 py-2.5 border rounded-xl text-xs sm:text-sm transition-all outline-none ${
                          canSelectAuthorEmail
                            ? "bg-white border-[#D1D5DB] focus:border-[#E8785A] focus:ring-2 focus:ring-[#E8785A]/15 text-[#111111]"
                            : "bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280] cursor-not-allowed"
                        }`}
                      />

                      {canSelectAuthorEmail && searchingEmails && (
                        <FiLoader className="w-3.5 h-3.5 text-[#E8785A] animate-spin absolute right-3" />
                      )}
                    </div>

                    {/* Searchable Email Autocomplete Dropdown (Admin / Developer only) */}
                    {canSelectAuthorEmail && emailDropdownOpen && (
                      <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-xl shadow-xl z-40 max-h-56 overflow-y-auto py-1">
                        {searchingEmails && emailResults.length === 0 ? (
                          <div className="px-3 py-3 text-xs text-[#6B7280] flex items-center gap-2">
                            <FiLoader className="w-3.5 h-3.5 animate-spin text-[#E8785A]" />
                            <span>Searching emails...</span>
                          </div>
                        ) : emailResults.length === 0 ? (
                          <div className="px-3 py-3 text-xs text-[#6B7280]">
                            No matching accounts found.
                          </div>
                        ) : (
                          emailResults.map((item) => {
                            const isSelected =
                              item.email.toLowerCase() ===
                              authorEmail.trim().toLowerCase();
                            return (
                              <button
                                key={item.userId}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handleSelectEmailItem(item);
                                }}
                                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#FFF5F2] transition-colors cursor-pointer ${
                                  isSelected ? "bg-[#FFF8F6]" : ""
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-[#111111] truncate">
                                    {item.email}
                                  </div>
                                  <div className="text-[11px] text-[#6B7280] truncate">
                                    {item.authorName || item.displayName}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-[#4B5563]">
                                    {item.role}
                                  </span>
                                  {isSelected && (
                                    <FiCheck className="w-3.5 h-3.5 text-[#E8785A]" />
                                  )}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tags Pill Container */}
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-[#111111] mb-1.5">
                    Tags
                  </label>
                  <div className="w-full min-h-[46px] px-3 py-2 bg-white border border-[#D1D5DB] focus-within:border-[#E8785A] focus-within:ring-2 focus-within:ring-[#E8785A]/15 rounded-xl flex flex-wrap items-center gap-1.5 transition-all">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[#1E293B] border border-[#E2E8F0] text-xs font-semibold"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="hover:text-red-600 transition-colors cursor-pointer"
                          aria-label={`Remove tag ${tag}`}
                        >
                          <FiX className="w-3 h-3" />
                        </button>
                      </span>
                    ))}

                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder={
                        tags.length === 0
                          ? "Add a tag (press Enter)..."
                          : "Add a tag..."
                      }
                      className="flex-1 min-w-[100px] text-xs sm:text-sm text-[#111111] placeholder:text-[#9CA3AF] outline-none bg-transparent"
                    />
                  </div>
                  <p className="text-[11px] text-[#9CA3AF] mt-1">
                    Press Enter or comma to add tags.
                  </p>
                </div>
              </div>

              {/* Right Column (Cover Image Dropzone) */}
              <div className="lg:col-span-5 flex flex-col">
                <label className="block text-xs sm:text-sm font-semibold text-[#111111] mb-1.5">
                  Cover Image
                </label>

                <input
                  type="file"
                  ref={coverInputRef}
                  onChange={handleCoverSelect}
                  accept="image/png, image/jpeg, image/webp"
                  className="hidden"
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingCover(true);
                  }}
                  onDragLeave={() => setIsDraggingCover(false)}
                  onDrop={handleCoverDrop}
                  onClick={() => coverInputRef.current?.click()}
                  className={`flex-1 min-h-[300px] rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer relative overflow-hidden group ${
                    isDraggingCover
                      ? "border-[#E8785A] bg-[#FFF5F2]"
                      : "border-[#CBD5E1] bg-[#FAF8F5]/60 hover:bg-[#FAF8F5] hover:border-[#94A3B8]"
                  }`}
                >
                  {coverImage ? (
                    <div className="relative w-full h-full flex flex-col items-center justify-center p-2">
                      <img
                        src={coverImage}
                        alt="Cover Preview"
                        className="max-h-[220px] rounded-xl object-contain shadow-md mb-3"
                      />
                      <p className="text-xs font-semibold text-[#111111] truncate max-w-[200px]">
                        {coverFileName || "Custom Cover Image"}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCoverImage(null);
                          setCoverFileName(null);
                        }}
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer"
                      >
                        <FiTrash2 className="w-3 h-3" />
                        <span>Remove image</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-[#FFF3EE] text-[#E8785A] flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
                        <FiUploadCloud className="w-6 h-6" />
                      </div>

                      <div className="space-y-1">
                        <p className="text-xs sm:text-sm text-[#374151]">
                          <span className="font-bold text-[#E8785A] hover:underline">
                            Click to upload
                          </span>{" "}
                          or drag and drop
                        </p>
                        <p className="text-[11px] text-[#9CA3AF]">
                          PNG, JPG, WEBP up to 10MB
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: FILE UPLOAD */}
        {step === 2 && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-xs space-y-5">
            <div>
              <h3 className="text-base font-bold font-syne text-[#111111]">
                Manuscript &amp; Document Files
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Upload your publication package (.pdf, .epub) and verify book
                metadata.
              </p>
            </div>

            <input
              type="file"
              ref={manuscriptInputRef}
              onChange={handleManuscriptSelect}
              accept=".pdf,.epub,.docx,.txt,.md"
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingManuscript(true);
              }}
              onDragLeave={() => setIsDraggingManuscript(false)}
              onDrop={handleManuscriptDrop}
              onClick={() => manuscriptInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                isDraggingManuscript
                  ? "border-[#E8785A] bg-[#FFF5F2]"
                  : "border-[#CBD5E1] hover:border-[#E8785A] bg-[#FAF8F5]/60 hover:bg-[#FAF8F5]"
              }`}
            >
              <div className="w-12 h-12 rounded-full bg-[#FFF3EE] text-[#E8785A] flex items-center justify-center mb-3">
                <FiFileText className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-[#374151]">
                <span className="font-bold text-[#E8785A] hover:underline">
                  Click to select manuscript file
                </span>{" "}
                or drag &amp; drop
              </p>
              <p className="text-[11px] text-[#9CA3AF] mt-1">
                Supported: PDF, DOCX, EPUB, TXT, MD (Max 100MB)
              </p>

              {manuscriptFile && (
                <div className="mt-4 px-3.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-xs font-semibold text-[#111111] flex items-center gap-2 shadow-2xs">
                  <FiCheck className="w-4 h-4 text-[#0ea472]" />
                  <span>{manuscriptFile}</span>
                  {manuscriptSize && (
                    <span className="text-[#6B7280]">({manuscriptSize})</span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setManuscriptFile(null);
                      setManuscriptFileObj(null);
                      setManuscriptSize("");
                      if (manuscriptInputRef.current) {
                        manuscriptInputRef.current.value = "";
                      }
                    }}
                    className="ml-1 text-[#9CA3AF] hover:text-red-600 transition-colors cursor-pointer"
                    aria-label="Remove manuscript file"
                  >
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                  ISBN (Numeric)
                </label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="Optional numeric ID"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-xl text-xs sm:text-sm text-[#111111] outline-none focus:border-[#E8785A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                  Page Count
                </label>
                <input
                  type="number"
                  min={0}
                  value={pages}
                  onChange={(e) => setPages(e.target.value)}
                  placeholder="e.g. 240"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-xl text-xs sm:text-sm text-[#111111] outline-none focus:border-[#E8785A]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111111] mb-1.5">
                  Chapters
                </label>
                <input
                  type="number"
                  min={0}
                  value={chapterNum}
                  onChange={(e) => setChapterNum(e.target.value)}
                  placeholder="e.g. 12"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-xl text-xs sm:text-sm text-[#111111] outline-none focus:border-[#E8785A]"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-[#111111] flex items-center gap-1.5">
                  <FiShield className="w-3.5 h-3.5 text-[#006A61]" />
                  Automated DRM &amp; Integrity Verification
                </span>
                <p className="text-[11px] text-[#6B7280]">
                  Apply cryptographic watermarking and index against piracy
                  networks.
                </p>
              </div>

              <input
                type="checkbox"
                checked={enableDrm}
                onChange={(e) => setEnableDrm(e.target.checked)}
                className="w-4 h-4 rounded accent-[#E8785A] cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* STEP 3: PREVIEW */}
        {step === 3 && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-xs space-y-5">
            <div>
              <h3 className="text-base font-bold font-syne text-[#111111]">
                Catalog Listing Preview
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Review how readers and reviewers will view this publication in
                the digital library.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-[#F8FAFC] border border-[#E5E7EB] flex flex-col sm:flex-row gap-5 items-start">
              {/* Cover preview */}
              <div className="w-[120px] h-[168px] rounded-xl bg-gradient-to-br from-[#063940] via-[#0B5560] to-[#041F24] border border-[#006A61]/40 p-3 flex flex-col justify-between text-white shrink-0 shadow-md relative overflow-hidden">
                {coverImage ? (
                  <img
                    src={coverImage}
                    alt="Book Cover"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <div className="bg-white/95 text-[#063940] rounded px-1.5 py-1 text-[8px] font-extrabold uppercase truncate">
                      {title || "Untitled"}
                    </div>
                    <div className="text-[7px] text-white/80 font-mono truncate">
                      {authorName || authorEmail}
                    </div>
                  </>
                )}
              </div>

              {/* Metadata Details */}
              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200/90 text-[#374151]">
                    {selectedCategoryName}
                  </span>
                  <span className="text-[11px] font-semibold text-[#E8785A]">
                    {isbn ? `ISBN ${isbn}` : "Pending ISBN"}
                  </span>
                  {pages && (
                    <span className="text-[11px] text-[#6B7280]">
                      • {pages} pages
                    </span>
                  )}
                  {chapterNum && (
                    <span className="text-[11px] text-[#6B7280]">
                      • {chapterNum} chapters
                    </span>
                  )}
                </div>

                <h4 className="text-lg font-bold font-syne text-[#111111]">
                  {title || "Untitled Book"}
                </h4>

                <p className="text-xs text-[#6B7280]">
                  Author:{" "}
                  <strong className="text-[#111111]">
                    {authorName || authorEmail}
                  </strong>{" "}
                  {authorName && authorEmail && (
                    <span className="font-mono text-[11px] text-[#9CA3AF]">
                      ({authorEmail})
                    </span>
                  )}
                </p>

                <p className="text-xs text-[#4B5563] leading-relaxed line-clamp-3">
                  {description || "No description provided."}
                </p>

                {tags.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-1">
                    <FiTag className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] text-[10px] font-semibold text-[#374151]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: SUBMIT */}
        {step === 4 && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-7 shadow-xs space-y-5">
            <div>
              <h3 className="text-base font-bold font-syne text-[#111111]">
                Editorial Ingestion Confirmation
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Confirm saving this book to the Digital Library database under{" "}
                <strong className="text-[#111111]">{authorEmail}</strong>.
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  title: "Author Account Verification",
                  desc: `Publication will be linked directly to ${authorEmail}.`,
                },
                {
                  title: "Metadata & Catalog Indexing",
                  desc: `Title "${title}" in category "${selectedCategoryName}".`,
                },
                {
                  title: "Manuscript Content Extraction",
                  desc: manuscriptFile
                    ? `Story content will be extracted from "${manuscriptFile}" (${manuscriptSize}) and saved as chapters.`
                    : "No manuscript file attached. You can upload or edit chapters later.",
                },
                {
                  title: "Editorial Pipeline Placement",
                  desc: "Book will be saved with status Pending Review for editorial approval.",
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5E7EB] flex items-start gap-3"
                >
                  <div className="w-5 h-5 rounded-full bg-[#EAFBF1] text-[#059669] flex items-center justify-center shrink-0 mt-0.5">
                    <FiCheck className="w-3.5 h-3.5" />
                  </div>
                  <div className="space-y-0.5">
                    <h5 className="text-xs font-bold text-[#111111]">
                      {item.title}
                    </h5>
                    <p className="text-[11px] text-[#6B7280]">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bottom Footer Actions */}
        <div className="flex items-center justify-between pt-2">
          {step === 1 ? (
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#FAFAFB] text-[#374151] text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as WizardStep)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E5E7EB] hover:bg-[#FAFAFB] text-[#374151] text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40"
            >
              <FiArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1) {
                  if (!title.trim()) {
                    showToast("error", "Please enter a book title.");
                    return;
                  }
                  if (!authorEmail.trim()) {
                    showToast("error", "Please select or enter an author email.");
                    return;
                  }
                }
                setStep((s) => (s + 1) as WizardStep);
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#111111] hover:bg-[#E8785A] active:scale-[0.99] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer"
            >
              <span>
                {step === 1
                  ? "Next: Upload File"
                  : step === 2
                    ? "Next: Preview"
                    : "Proceed to Submit"}
              </span>
              <FiArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinalSubmit}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#E8785A] hover:bg-[#D96948] active:scale-[0.99] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <FiLoader className="w-4 h-4 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <>
                  <span>Confirm &amp; Submit Publication</span>
                  <FiCheck className="w-4 h-4" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </LibraryModalShell>
  );
}
