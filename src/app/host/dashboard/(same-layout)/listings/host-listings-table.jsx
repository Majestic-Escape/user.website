"use client";

import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown, ChevronDown, MoreHorizontal } from "lucide-react";
import MediaImage from "@/components/ui/media-image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import CheckInModal from "@/components/checkin-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageCarouselPopup } from "./image-carousel-popup";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { formatDate, parseFiniteNumber } from "@/lib/format";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { USER } from "@/lib/query-presets";
import { queryKeys } from "@/lib/query-keys";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://server-me.vercel.app/api/v1";

const StatusPill = ({ status }) => {
  const getStatusColor = (status) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-800";
      case "processing":
        return "bg-yellow-100 text-yellow-800";
      case "incomplete":
        return "bg-orange-100 text-orange-800";
      case "inactive":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <span
      className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(
        status,
      )}`}
    >
      {status === "processing"
        ? "Sent for approval"
        : status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
};

const getUserPropertyListings = async (userEmail, page = 1, limit = 10) => {
  try {
    const getLocalData = await localStorage.getItem("token");
    const data = JSON.parse(getLocalData);

    const response = await axios.get(
      `${API_BASE_URL}/properties/user-properties/${userEmail}`,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data}`,
        },
        params: { page, limit },
      },
    );
    return response.data;
  } catch (error) {
    throw new Error(
      error.response?.data?.message || "Failed to fetch user listings",
    );
  }
};

const SkeletonRow = ({ columns }) => (
  <TableRow>
    {columns.map((column, index) => (
      <TableCell key={index}>
        <Skeleton className="h-4 w-full" />
      </TableCell>
    ))}
  </TableRow>
);

export function HostListingsTable({ userEmail }) {
  const [sorting, setSorting] = useState([]);
  const [columnFilters, setColumnFilters] = useState([]);
  const [columnVisibility, setColumnVisibility] = useState({});
  const [rowSelection, setRowSelection] = useState({});
  const [delistDialogOpen, setDelistDialogOpen] = useState(false);
  const [listingToDelist, setListingToDelist] = useState(null);
  const [relistDialogOpen, setRelistDialogOpen] = useState(false);
  const [listingToRelist, setListingToRelist] = useState(null);
  // Delete a draft ("incomplete") or withdraw a pending submission ("processing").
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [listingToDelete, setListingToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);
  const [imagePopupOpen, setImagePopupOpen] = useState(false);
  const [selectedImages, setSelectedImages] = useState([]);
  const [selectedPropertyName, setSelectedPropertyName] = useState("");
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedListing, setSelectedListing] = useState(null);
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("gogog", userEmail);
  }
  // Cached per host + page (USER preset). Dashboard → listings → dashboard
  // no longer refetches on every visit; page changes keep the previous rows
  // (dimmed) instead of skeletons. Mutations invalidate hostListingsAll.
  const queryClient = useQueryClient();
  const {
    data = [],
    isPending: loading,
    isPlaceholderData,
    isFetching,
  } = useQuery({
    queryKey: queryKeys.hostListings(userEmail, page),
    queryFn: async () => {
      const response = await getUserPropertyListings(userEmail, page);
      return Array.isArray(response?.listings) ? response.listings : [];
    },
    enabled: !!userEmail,
    ...USER,
    placeholderData: keepPreviousData,
  });
  const fetchListings = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.hostListingsAll }),
    [queryClient],
  );

  const handleImageClick = useCallback((images, propertyName) => {
    setSelectedImages(images);
    setSelectedPropertyName(propertyName);
    setImagePopupOpen(true);
  }, []);
  // Opening a confirmation dialog used to refetch the whole table; the
  // refetch now happens once, after the mutation succeeds.
  const handleRelistClick = useCallback((listing) => {
    setListingToRelist(listing);
    setRelistDialogOpen(true);
  }, []);
  const handleDelistClick = useCallback((listing) => {
    setListingToDelist(listing);
    setDelistDialogOpen(true);
  }, []);
  const handleDeleteClick = useCallback((listing) => {
    setListingToDelete(listing);
    setDeleteDialogOpen(true);
  }, []);

  const handleConfirmDelete = useCallback(async () => {
    if (!listingToDelete || deleting) return;
    setDeleting(true);
    try {
      const getLocalData = await localStorage.getItem("token");
      const data = JSON.parse(getLocalData);
      const response = await fetch(
        `${API_BASE_URL}/properties/host/${listingToDelete._id}`,
        {
          headers: {
            Authorization: `Bearer ${data}`,
            "Content-Type": "application/json",
          },
          method: "DELETE",
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        // the server names why (bookings attached, not a draft any more, …)
        throw new Error(result?.message || "Failed to delete the listing");
      }
      setDeleteDialogOpen(false);
      setListingToDelete(null);
      // Only after the 2xx: this table and the listing itself.
      fetchListings();
      queryClient.invalidateQueries({
        queryKey: queryKeys.propertyAll(listingToDelete._id),
      });
      toast.success(
        listingToDelete.status === "processing"
          ? "Submission withdrawn and deleted"
          : "Draft deleted",
      );
    } catch (error) {
      console.error("Failed to delete listing:", error);
      toast.error(error?.message || "Failed to delete the listing");
    } finally {
      setDeleting(false);
    }
  }, [listingToDelete, deleting, fetchListings, queryClient]);

  const handleConfirmDelist = useCallback(async () => {
    if (listingToDelist) {
      try {
        const getLocalData = await localStorage.getItem("token");
        const data = JSON.parse(getLocalData);

        const response = await fetch(
          `${API_BASE_URL}/properties/host/delist/${
            listingToDelist._id
          }?hostSide=${true}`,
          {
            headers: {
              Authorization: `Bearer ${data}`,
              "Content-Type": "application/json",
            },
            method: "PATCH",
          },
        );

        if (!response.ok) {
          // e.g. 409: only a live listing can be delisted — say why
          const body = await response.json().catch(() => null);
          toast.error(body?.message || "Failed to delist listing");
          return;
        }

        // setData((prevData) =>
        //   prevData.filter((item) => item._id !== listingToDelete._id)
        // );
        setDelistDialogOpen(false);
        setListingToDelist(null);
        // Only after the 2xx: this table, the listing itself, and the public
        // feed/search results that no longer include it.
        fetchListings();
        queryClient.invalidateQueries({
          queryKey: queryKeys.propertyAll(listingToDelist._id),
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.frontStaysAll });
        queryClient.invalidateQueries({ queryKey: queryKeys.searchAll });
        toast.success("Listing delisted successfully");
      } catch (error) {
        console.error("Failed to delist listing:", error);
        toast.error("Failed to delist listing");
        // You might want to show an error message to the user here
      }
    }
  }, [listingToDelist, fetchListings, queryClient]);

  const handleConfirmRelist = useCallback(async () => {
    if (listingToRelist) {
      try {
        const getLocalData = await localStorage.getItem("token");
        const data = JSON.parse(getLocalData);

        const response = await fetch(
          `${API_BASE_URL}/properties/host/reactivate/${listingToRelist._id}`,
          {
            headers: {
              Authorization: `Bearer ${data}`,
              "Content-Type": "application/json",
            },
            method: "PATCH",
          },
        );

        if (!response.ok) {
          // 409: a listing that needs review / is under a moderation ban
          // cannot be relisted by its host — the API says why.
          const body = await response.json().catch(() => null);
          toast.error(body?.message || "Failed to relist listing");
          return;
        }

        // setData((prevData) =>
        //   prevData.filter((item) => item._id !== listingToDelete._id)
        // );
        const result = await response.json();
        // The API answers an admin-delisted listing with
        // { listing: "adminDelist" } (this used to read result.data and
        // reported success).
        if (result.listing === "adminDelist" || result.data === "adminDelist") {
          toast.error("This listing was delisted by Majestic Escape. Contact support to relist it.");
          return;
        }
        setRelistDialogOpen(false);
        setListingToRelist(null);
        fetchListings();
        queryClient.invalidateQueries({
          queryKey: queryKeys.propertyAll(listingToRelist._id),
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.frontStaysAll });
        queryClient.invalidateQueries({ queryKey: queryKeys.searchAll });
        toast.success("Listing relisted successfully");
      } catch (error) {
        console.error("Failed to relist listing:", error);
        toast.error("Failed to relist listing");
        // You might want to show an error message to the user here
      }
    }
  }, [listingToRelist, fetchListings, queryClient]);
  if (process.env.NEXT_PUBLIC_ENV === "dev") {
    console.log("all the ", selectedListing);
  }
  const columns = React.useMemo(
    () => [
      {
        accessorKey: "photos",
        header: "Thumbnail",
        cell: ({ row }) => {
          const photos = row.getValue("photos");
          return photos && photos.length > 0 ? (
            <MediaImage
              src={photos[0] || "/placeholder.svg"}
              alt="Property thumbnail"
              width={50}
              height={50}
              className="h-[50px] w-[50px] object-cover rounded-md cursor-pointer"
              onClick={() => handleImageClick(photos, row.getValue("title"))}
            />
          ) : (
            <div className="w-[50px] h-[50px] bg-gray-200 rounded-md"></div>
          );
        },
      },
      {
        accessorKey: "title",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
            >
              Title
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => {
          const title = row.getValue("title") || "";
          const truncated =
            title.length > 30 ? title.substring(0, 30) + "…" : title;

          return (
            <span
              title={title}
              className="block max-w-[250px] truncate cursor-pointer"
            >
              {truncated}
            </span>
          );
        },
      },
      {
        accessorKey: "propertyType",
        header: "Property Type",
      },
      {
        accessorKey: "placeType",
        header: "Place Type",
      },
      {
        accessorKey: "guests",
        header: "Guests",
      },
      {
        accessorKey: "bedrooms",
        header: "Bedrooms",
      },
      {
        accessorKey: "beds",
        header: "Beds",
      },
      {
        accessorKey: "bathrooms",
        header: "Bathrooms",
      },
      {
        accessorKey: "basePrice",
        header: () => <div className="text-right">Base Price</div>,
        cell: ({ row }) => {
          // Incomplete listings have no basePrice yet: show "—", not ₹NaN.
          const price = parseFiniteNumber(row.getValue("basePrice"));
          const formatted =
            price === null
              ? "—"
              : new Intl.NumberFormat("en-IN", {
                  style: "currency",
                  currency: "INR",
                }).format(price);

          return <div className="text-right font-medium">{formatted}</div>;
        },
      },
      {
        accessorKey: "status",
        header: ({ column }) => {
          return (
            <Button
              variant="ghost"
              onClick={() =>
                column.toggleSorting(column.getIsSorted() === "asc")
              }
            >
              Status
              <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
          );
        },
        cell: ({ row }) => <StatusPill status={row.getValue("status")} />,
      },
      {
        accessorKey: "createdAt",
        header: "Created At",
        cell: ({ row }) => (
          <div className="text-center">
            {formatDate(row.getValue("createdAt"), {
              day: "numeric",
              month: "numeric",
              year: "numeric",
            })}
          </div>
        ),
      },
      {
        id: "actions",
        enableHiding: false,
        cell: ({ row }) => {
          const listing = row.original;

          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                {/* 44 px on phones, where this menu sits on the listing card (px: the root font is 15 px) */}
                <Button variant="ghost" className="h-[44px] w-[44px] p-0 lg:h-8 lg:w-8">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => navigator.clipboard.writeText(listing._id)}
                >
                  Copy listing ID
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() =>
                    router.push(`/host/dashboard/edit-listing/${listing._id}`)
                  }
                >
                  Edit listing
                </DropdownMenuItem>

                {/* <DropdownMenuItem
                  onClick={() => {
                    setSelectedListing(listing);
                    setModalOpen(true);
                  }}
                >
                  Add Time
                </DropdownMenuItem> */}
                <DropdownMenuItem
                  onClick={() => {
                    router.push(
                      `/host/dashboard/calendar?propertyId=${listing._id}`,
                    );
                  }}
                >
                  Calendar
                </DropdownMenuItem>
                {listing.status == "active" ? (
                  <>
                    <DropdownMenuItem
                      onClick={() => handleDelistClick(listing)}
                    >
                      Delist listing
                    </DropdownMenuItem>
                  </>
                ) : listing.status == "inactive" ? (
                  <DropdownMenuItem onClick={() => handleRelistClick(listing)}>
                    Reactivate
                  </DropdownMenuItem>
                ) : listing.status == "incomplete" ||
                  listing.status == "processing" ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-red-600 focus:bg-red-50 focus:text-red-700"
                      data-testid="delete-listing"
                      onClick={() => handleDeleteClick(listing)}
                    >
                      {listing.status == "processing"
                        ? "Withdraw & delete"
                        : "Delete draft"}
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [handleImageClick, handleDelistClick, handleDeleteClick],
  );

  const table = useReactTable({
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
  });

  const handlePageChange = useCallback((newPage) => {
    setPage(newPage);
  }, []);

  return (
    <div className="space-y-4 grid grid-cols-1">
      <div className="w-full ">
        <Dialog open={relistDialogOpen} onOpenChange={setRelistDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Reactivation</DialogTitle>
              <DialogDescription>
                Are you sure you want to reactivate the listing &quot;
                {listingToRelist?.title}&quot;? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setRelistDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                className="focus:outline-none text-white bg-green-700 hover:bg-green-800 focus:ring-4 focus:ring-green-300 font-medium rounded-lg text-sm px-5 py-2.5 me-2 mb-2 dark:bg-green-600 dark:hover:bg-green-700 dark:focus:ring-green-800"
                onClick={handleConfirmRelist}
              >
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={delistDialogOpen} onOpenChange={setDelistDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Delisting</DialogTitle>
              <DialogDescription>
                Are you sure you want to delist the listing "
                {listingToDelist?.title}"? This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDelistDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleConfirmDelist}>
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            if (!deleting) setDeleteDialogOpen(open);
          }}
        >
          <DialogContent data-testid="delete-listing-dialog">
            <DialogHeader>
              <DialogTitle>
                {listingToDelete?.status === "processing"
                  ? "Withdraw and delete this listing?"
                  : "Delete this draft?"}
              </DialogTitle>
              <DialogDescription>
                {listingToDelete?.status === "processing"
                  ? `"${listingToDelete?.title || "Untitled listing"}" is waiting for approval. Withdrawing deletes it and its photos permanently — you can submit a new listing any time.`
                  : `"${listingToDelete?.title || "Untitled draft"}" and its photos are removed permanently. This cannot be undone.`}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={deleting}
                data-testid="confirm-delete-listing"
              >
                {deleting ? "Deleting…" : "Delete"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <ImageCarouselPopup
          isOpen={imagePopupOpen}
          onClose={() => setImagePopupOpen(false)}
          images={selectedImages}
          propertyName={selectedPropertyName}
        />
        {/* Wraps on phones: the filter takes a full row instead of collapsing to
            ~77px next to the fixed-width status select and Columns button. */}
        <div className="flex flex-wrap items-center gap-2 py-4">
          <Input
            placeholder="Filter listings..."
            value={table.getColumn("title")?.getFilterValue() ?? ""}
            onChange={(event) =>
              table.getColumn("title")?.setFilterValue(event.target.value)
            }
            className="w-full sm:max-w-sm"
          />
          <Select
            value={table.getColumn("status")?.getFilterValue() ?? ""}
            onValueChange={(value) =>
              table.getColumn("status")?.setFilterValue(value)
            }
          >
            <SelectTrigger className="w-[max(180px,12rem)] max-w-[calc(100vw-2rem)]">
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="processing">Sent for approval</SelectItem>
              <SelectItem value="incomplete">Incomplete</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="ml-auto hidden lg:inline-flex">
                Columns <ChevronDown className="ml-2 h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table
                .getAllColumns()
                .filter((column) => column.getCanHide())
                .map((column) => {
                  return (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      className="capitalize"
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) =>
                        column.toggleVisibility(!!value)
                      }
                    >
                      {column.id}
                    </DropdownMenuCheckboxItem>
                  );
                })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <CheckInModal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          propertyId={selectedListing?._id}
          listing={selectedListing}
          setOpen={setModalOpen}
        />
        {/* phones and tablets: listing cards (Airbnb's Listings tab), tap to edit; the same
            actions menu as the table row. The table (12 columns) from 1024 px. */}
        <ul className="space-y-3 lg:hidden" aria-label="Your listings">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl border border-gray-200 p-3" aria-hidden="true">
                <Skeleton className="h-16 w-16 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </li>
            ))
          ) : table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map((row) => {
              const l = row.original;
              const actions = row.getVisibleCells().find((c) => c.column.id === "actions");
              return (
                <li key={row.id} className="relative rounded-xl border border-gray-200 bg-white shadow-sm">
                  <Link
                    href={`/host/dashboard/edit-listing/${l._id}`}
                    prefetch={false}
                    className="flex items-center gap-3 rounded-xl p-3 pr-14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primaryGreen"
                  >
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                      {l.photos?.[0] ? (
                        <MediaImage src={l.photos[0]} alt="" fill sizes="64px" className="object-cover" />
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-semibold leading-snug text-absoluteDark">
                        {l.title || "Untitled listing"}
                      </p>
                      <p className="mt-0.5 truncate text-sm capitalize text-stone">
                        {[l.propertyType, l.address?.city].filter(Boolean).join(" · ")}
                      </p>
                      {l.status ? (
                        <div className="mt-1">
                          <StatusPill status={l.status} />
                        </div>
                      ) : null}
                    </div>
                  </Link>
                  <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                    {actions ? flexRender(actions.column.columnDef.cell, actions.getContext()) : null}
                  </div>
                </li>
              );
            })
          ) : (
            <li className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-stone">
              No listings match.
            </li>
          )}
        </ul>
        <div className="hidden w-full overflow-x-auto lg:block">
          <div className="rounded-md border">
            <Table className="w-full table-auto">
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      return (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody
                className={
                  isPlaceholderData || isFetching
                    ? "opacity-60 transition-opacity"
                    : "transition-opacity"
                }
              >
                {loading ? (
                  Array.from({ length: 10 }).map((_, index) => (
                    <SkeletonRow key={index} columns={columns} />
                  ))
                ) : table.getRowModel().rows?.length ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() && "selected"}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="h-24 text-center"
                    >
                      No results.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
        <div className="flex items-center justify-end space-x-2 py-4">
          <div className="flex-1 text-sm text-muted-foreground">
            {table.getFilteredSelectedRowModel().rows.length} of{" "}
            {table.getFilteredRowModel().rows.length} row(s) selected.
          </div>
          <div className="space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(Math.max(page - 1, 1))}
              disabled={page === 1 || loading}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(page + 1)}
              disabled={data.length < 10 || loading}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
