import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
  Vibration,
  SafeAreaView,
  Modal,
  Keyboard,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import {
  ChevronLeft,
  Trash2,
  Package,
  Layers,
  CheckCircle2,
  CircleX,
  Barcode,
  X,
  User,
  Clock,
  QrCode,
  Plus,
  ClipboardList,
} from "lucide-react-native";

import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  runTransaction,
} from "firebase/firestore";

import { firestore_db } from "../../../../../assets/scripts/firebase";
import { get_iso_date_now } from "../../../../../assets/scripts/functions/format";

// =====================================================
// HELPERS
// =====================================================

const format_date = (value) => {
  if (!value) return "N/A";

  const date = new Date(value);

  if (isNaN(date.getTime())) return value;

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";

  hours = hours % 12 || 12;

  return `${month}-${day}-${year} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
};

const format_number = (value) =>
  (Number(value) || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

const get_picked_qty = (picked_list = []) =>
  picked_list.reduce(
    (total, item) => total + Number(item.qty ?? item.qty_base ?? 0),
    0,
  );

// =====================================================
// COMPONENT
// =====================================================

const Add_Picking = ({ route, navigation }) => {
  const { user_data, pick_number, pick_id, selected_item, item_index } =
    route.params;

  const scanner_input_ref = useRef(null);
  const isFocused = useIsFocused();

  const [loading, set_loading] = useState(false);

  const [scanned_picks, set_scanned_picks] = useState(
    selected_item.picked_list || [],
  );

  const [scan_input_text, set_scan_input_text] = useState("");

  // MODALS
  const [method_modal_visible, set_method_modal_visible] = useState(false);

  const [normal_modal_visible, set_normal_modal_visible] = useState(false);

  const [normal_qty, set_normal_qty] = useState("");

  // PICKING METHOD
  const [selected_method, set_selected_method] = useState("");

  // =====================================================
  // COMPUTATIONS
  // =====================================================

  const total_picked_qty = get_picked_qty(scanned_picks);

  const target_qty = Number(
    selected_item.qty_issued ??
      selected_item.qty ??
      selected_item.qty_original ??
      0,
  );

  const remaining_qty = Math.max(target_qty - total_picked_qty, 0);

  const is_qty_reached = target_qty > 0 && total_picked_qty >= target_qty;

  const normal_count = scanned_picks.filter(
    (item) => item.picked_type === "Normal",
  ).length;

  const bulk_count = scanned_picks.filter(
    (item) => item.picked_type === "Bulk",
  ).length;

  // =====================================================
  // AUTO FOCUS FOR RF SCANNER
  // =====================================================

  useEffect(() => {
    let focus_interval = null;

    if (
      isFocused &&
      selected_method === "Bulk" &&
      !method_modal_visible &&
      !normal_modal_visible
    ) {
      focus_interval = setInterval(() => {
        scanner_input_ref.current?.focus();
      }, 500);
    }

    return () => {
      if (focus_interval) clearInterval(focus_interval);
    };
  }, [isFocused, selected_method, method_modal_visible, normal_modal_visible]);

  // =====================================================
  // GET PICKING DOCUMENT REFERENCE
  // Search using the id DATAFIELD
  // =====================================================

  const get_picking_doc_ref = async () => {
    const picking_collection_ref = collection(
      firestore_db,
      "DB1_ERP_SYSTEM",
      "TBL_PICKING",
      "DATA",
    );

    const picking_query = query(
      picking_collection_ref,
      where("id", "==", pick_id),
    );

    const picking_snapshot = await getDocs(picking_query);

    if (picking_snapshot.empty) {
      throw new Error(`Picking List ${pick_number} was not found.`);
    }

    return doc(
      firestore_db,
      "DB1_ERP_SYSTEM",
      "TBL_PICKING",
      "DATA",
      picking_snapshot.docs[0].id,
    );
  };

  // =====================================================
  // SELECT PICKING METHOD
  // =====================================================

  const handle_select_method = (method) => {
    set_selected_method(method);
    set_method_modal_visible(false);

    if (method === "Normal") {
      set_normal_qty("");
      set_normal_modal_visible(true);
    } else {
      set_normal_modal_visible(false);

      setTimeout(() => {
        scanner_input_ref.current?.focus();
      }, 300);
    }
  };

  // =====================================================
  // NORMAL PICKING
  // =====================================================

  const handle_normal_picking = async () => {
    const clean_qty = Number(normal_qty);

    if (!normal_qty.trim() || !Number.isFinite(clean_qty) || clean_qty <= 0) {
      Alert.alert("Validation Error", "Please enter a valid picking quantity.");
      return;
    }

    if (target_qty > 0 && clean_qty > remaining_qty) {
      Alert.alert(
        "Quantity Exceeded",
        `The remaining quantity is only ${format_number(remaining_qty)} ${selected_item.uom || selected_item.unit}.`,
      );
      return;
    }

    set_loading(true);
    Keyboard.dismiss();

    try {
      const picked_date = get_iso_date_now();

      const picked_by =
        `${user_data?.first_name || ""} ${user_data?.last_name || ""}`.trim() ||
        "N/A";

      const new_pick = {
        picked_type: "Normal",
        qty: clean_qty,
        uom: selected_item.uom || selected_item.unit || "",
        picked_by,
        picked_date,
      };

      const picking_doc_ref = await get_picking_doc_ref();

      let updated_picked_list = [];

      await runTransaction(firestore_db, async (transaction) => {
        const picking_snap = await transaction.get(picking_doc_ref);

        if (!picking_snap.exists()) {
          throw new Error("Picking List record no longer exists.");
        }

        const current_data = picking_snap.data();

        const updated_item_list = [...(current_data.item_list || [])];

        const current_item = updated_item_list[item_index];

        if (!current_item) {
          throw new Error("Selected item no longer exists.");
        }

        const current_picked_list = [...(current_item.picked_list || [])];

        const current_total = get_picked_qty(current_picked_list);

        const current_remaining = Math.max(target_qty - current_total, 0);

        if (target_qty > 0 && clean_qty > current_remaining) {
          throw new Error(
            `Only ${format_number(current_remaining)} ${selected_item.uom || selected_item.unit} remaining.`,
          );
        }

        updated_picked_list = [...current_picked_list, new_pick];

        updated_item_list[item_index] = {
          ...current_item,
          picked_list: updated_picked_list,
        };

        transaction.update(picking_doc_ref, {
          item_list: updated_item_list,
        });
      });

      set_scanned_picks(updated_picked_list);

      set_normal_modal_visible(false);
      set_normal_qty("");

      if (route.params?.onReturn) {
        route.params.onReturn(updated_picked_list);
      }

      Vibration.vibrate(50);

      Alert.alert(
        "Picking Successful",
        `${format_number(clean_qty)} ${selected_item.uom || selected_item.unit} successfully picked.`,
      );

      // Return to picking method selection
      set_selected_method("");
      set_method_modal_visible(false);
    } catch (error) {
      console.error("Normal Picking Error:", error);

      Alert.alert(
        "Transaction Error",
        error.message || "Failed to process Normal Picking.",
      );
    } finally {
      set_loading(false);
    }
  };

  // =====================================================
  // BULK PICKING CONFIRMATION
  // =====================================================

  const process_lpn_confirmation = async (fetched_lpn_data) => {
    set_loading(true);

    try {
      const lpn_id = fetched_lpn_data.lpn_id;

      const inv_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        lpn_id,
      );

      const picking_doc_ref = await get_picking_doc_ref();

      const picked_date = get_iso_date_now();

      const picked_by =
        `${user_data?.first_name || ""} ${user_data?.last_name || ""}`.trim() ||
        "N/A";

      let updated_picked_list = [];

      await runTransaction(firestore_db, async (transaction) => {
        // Read both documents before performing any writes
        const picking_snap = await transaction.get(picking_doc_ref);

        const inv_snap = await transaction.get(inv_doc_ref);

        if (!picking_snap.exists()) {
          throw new Error("Picking List record no longer exists.");
        }

        if (!inv_snap.exists()) {
          throw new Error("LPN record no longer exists.");
        }

        const current_lpn_data = inv_snap.data();

        // CHECK IF LPN IS ALREADY TAGGED
        if (
          current_lpn_data.pl_number_ref &&
          current_lpn_data.pl_number_ref.trim() !== ""
        ) {
          throw new Error(
            `LPN ${lpn_id} is already assigned to Picking List ${current_lpn_data.pl_number_ref}.`,
          );
        }

        // CHECK LPN STATUS
        if (current_lpn_data.lpn_status !== "Available") {
          throw new Error(
            `LPN ${lpn_id} is not Available. Current status: ${current_lpn_data.lpn_status || "N/A"}.`,
          );
        }

        // CHECK ITEM CODE
        if (current_lpn_data.item_code !== selected_item.item_code) {
          throw new Error(
            `Item mismatch. Scanned LPN item: ${current_lpn_data.item_code}. Target item: ${selected_item.item_code}.`,
          );
        }

        // CHECK DUPLICATE IN PICKED LIST
        const current_data = picking_snap.data();

        const updated_item_list = [...(current_data.item_list || [])];

        const current_item = updated_item_list[item_index];

        if (!current_item) {
          throw new Error("Selected item no longer exists.");
        }

        const current_picked_list = [...(current_item.picked_list || [])];

        if (current_picked_list.some((item) => item.lpn_id === lpn_id)) {
          throw new Error(`LPN ${lpn_id} is already included in this item.`);
        }

        const current_total = get_picked_qty(current_picked_list);

        const current_remaining = Math.max(target_qty - current_total, 0);

        const lpn_qty = Number(current_lpn_data.qty_base || 0);

        if (lpn_qty <= 0) {
          throw new Error(`LPN ${lpn_id} has an invalid quantity.`);
        }

        if (target_qty > 0 && lpn_qty > current_remaining) {
          throw new Error(
            `LPN quantity (${format_number(lpn_qty)}) exceeds the remaining picking quantity (${format_number(current_remaining)}).`,
          );
        }

        // CREATE PICKED RECORD
        const new_pick = {
          ...current_lpn_data,

          picked_type: "Bulk",

          lpn_id,
          qty_base: lpn_qty,

          picked_by,
          picked_date,
        };

        updated_picked_list = [...current_picked_list, new_pick];

        updated_item_list[item_index] = {
          ...current_item,
          picked_list: updated_picked_list,
        };

        // UPDATE PICKING LIST
        transaction.update(picking_doc_ref, {
          item_list: updated_item_list,
        });

        // TAG LPN
        transaction.update(inv_doc_ref, {
          pl_number_ref: pick_number,
          pl_picked_by: picked_by,
          pl_picked_date: picked_date,
        });
      });

      // UPDATE LOCAL UI
      set_scanned_picks(updated_picked_list);

      if (route.params?.onReturn) {
        route.params.onReturn(updated_picked_list);
      }

      Vibration.vibrate(50);

      Alert.alert(
        "Bulk Picking Successful",
        `LPN ${lpn_id} successfully added.\n\nQuantity: ${format_number(fetched_lpn_data.qty_base)} ${fetched_lpn_data.uom_base || ""}`,
      );
      set_selected_method("");
      set_scan_input_text("");
    } catch (error) {
      console.error("Bulk Picking Error:", error);

      Vibration.vibrate([100, 50, 100]);

      Alert.alert(
        "Picking Error",
        error.message || "Failed to process Bulk Picking.",
      );
    } finally {
      set_loading(false);
    }
  };

  // =====================================================
  // SEARCH LPN
  // =====================================================

  const handle_search_lpn = async (value) => {
    const clean_id = value.trim();

    if (!clean_id || loading) return;

    set_scan_input_text("");
    set_loading(true);

    Vibration.vibrate(50);

    try {
      const inv_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        clean_id,
      );

      const inv_snap = await getDoc(inv_doc_ref);

      if (!inv_snap.exists()) {
        throw new Error(`LPN ${clean_id} does not exist in inventory.`);
      }

      const fetched_data = inv_snap.data();

      // CHECK EXISTING PICKING REFERENCE
      if (
        fetched_data.pl_number_ref &&
        fetched_data.pl_number_ref.trim() !== ""
      ) {
        throw new Error(
          `LPN ${clean_id} is already assigned to Picking List ${fetched_data.pl_number_ref}.`,
        );
      }

      // CHECK AVAILABILITY
      if (fetched_data.lpn_status !== "Available") {
        throw new Error(
          `LPN ${clean_id} is not Available. Current status: ${fetched_data.lpn_status || "N/A"}.`,
        );
      }

      // CHECK ITEM CODE
      if (fetched_data.item_code !== selected_item.item_code) {
        throw new Error(
          `Item mismatch. Scanned LPN: ${fetched_data.item_code}. Selected item: ${selected_item.item_code}.`,
        );
      }

      await process_lpn_confirmation({
        ...fetched_data,
        lpn_id: fetched_data.lpn_id || clean_id,
      });
    } catch (error) {
      console.error("Search LPN Error:", error);

      Vibration.vibrate([100, 50, 100]);

      Alert.alert(
        "LPN Validation Error",
        error.message || "Failed to search LPN.",
      );

      set_loading(false);
    }
  };

  // =====================================================
  // REMOVE PICKED RECORD
  // =====================================================

  const handle_remove_pick = (index) => {
    const pick_to_remove = scanned_picks[index];

    const is_bulk = pick_to_remove.picked_type === "Bulk";

    const description = is_bulk
      ? `LPN ${pick_to_remove.lpn_id}`
      : `${format_number(pick_to_remove.qty)} ${pick_to_remove.uom || selected_item.uom || selected_item.unit}`;

    Alert.alert(
      "Remove Pick",
      `Are you sure you want to remove ${description}?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            set_loading(true);

            try {
              const picking_doc_ref = await get_picking_doc_ref();

              let updated_picked_list = [];

              let inv_doc_ref = null;

              if (is_bulk) {
                inv_doc_ref = doc(
                  firestore_db,
                  "DB1_ERP_SYSTEM",
                  "TBL_INVENTORY_COUNT",
                  "DATA",
                  pick_to_remove.lpn_id,
                );
              }

              await runTransaction(firestore_db, async (transaction) => {
                const picking_snap = await transaction.get(picking_doc_ref);

                if (!picking_snap.exists()) {
                  throw new Error("Picking List record no longer exists.");
                }

                let inv_snap = null;

                if (is_bulk) {
                  inv_snap = await transaction.get(inv_doc_ref);
                }

                const current_data = picking_snap.data();

                const updated_item_list = [...(current_data.item_list || [])];

                const current_item = updated_item_list[item_index];

                if (!current_item) {
                  throw new Error("Selected item no longer exists.");
                }

                const current_picked_list = [
                  ...(current_item.picked_list || []),
                ];

                const current_pick = current_picked_list[index];

                if (!current_pick) {
                  throw new Error("Picked record no longer exists.");
                }

                // ENSURE THE PICK RECORD IS THE SAME
                if (is_bulk && current_pick.lpn_id !== pick_to_remove.lpn_id) {
                  throw new Error(
                    "Picking record changed. Please refresh and try again.",
                  );
                }

                updated_picked_list = current_picked_list.filter(
                  (_, idx) => idx !== index,
                );

                updated_item_list[item_index] = {
                  ...current_item,
                  picked_list: updated_picked_list,
                };

                // UPDATE PICKING LIST
                transaction.update(picking_doc_ref, {
                  item_list: updated_item_list,
                });

                // CLEAR LPN REFERENCE
                if (is_bulk && inv_snap?.exists()) {
                  const inv_data = inv_snap.data();

                  if (inv_data.pl_number_ref !== pick_number) {
                    throw new Error(
                      `LPN ${pick_to_remove.lpn_id} is no longer assigned to this Picking List.`,
                    );
                  }

                  transaction.update(inv_doc_ref, {
                    pl_number_ref: "",
                    pl_picked_by: "",
                    pl_picked_date: "",
                  });
                }
              });

              set_scanned_picks(updated_picked_list);

              if (route.params?.onReturn) {
                route.params.onReturn(updated_picked_list);
              }

              Vibration.vibrate(40);
            } catch (error) {
              console.error("Remove Pick Error:", error);

              Alert.alert(
                "Removal Error",
                error.message || "Failed to remove picked record.",
              );
            } finally {
              set_loading(false);
            }
          },
        },
      ],
    );
  };

  // =====================================================
  // SWITCH PICKING METHOD
  // =====================================================

  const handle_change_method = () => {
    set_selected_method("");
    set_method_modal_visible(true);
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {/* HIDDEN RF SCANNER INPUT */}
      <TextInput
        ref={scanner_input_ref}
        className="w-0.5 h-0.5 opacity-0 absolute"
        value={scan_input_text}
        onChangeText={set_scan_input_text}
        onSubmitEditing={(event) => {
          handle_search_lpn(event.nativeEvent.text);
        }}
        autoFocus
        showSoftInputOnFocus={false}
        blurOnSubmit={false}
      />

      {/* HEADER */}
      <View className="px-6 pb-4 flex-row items-center border-b border-slate-100">
        <TouchableOpacity onPress={() => navigation.goBack()} className="p-2">
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>

        <View className="ml-2 flex-1">
          <Text style={{ fontFamily: "Outfit-Bold" }} className="text-xl">
            Outbound Picking
          </Text>

          <Text className="text-slate-500 text-xs">
            {selected_method === "Bulk"
              ? "Scan LPN barcode to add Bulk Pick"
              : "Manage picked quantities"}
          </Text>
        </View>

        <Layers size={24} color="#0284c7" />
      </View>

      {/* MAIN CONTENT */}
      <View className="flex-1 bg-slate-50 px-4 pt-3">
        {/* ITEM DETAILS CARD */}
        <View className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm mb-3">
          {/* TOP BAR */}
          <View className="flex-row justify-between items-start mb-2">
            <View className="flex-row items-center flex-1 pr-2">
              <View
                className={`px-2 py-0.5 rounded-md ${
                  is_qty_reached ? "bg-emerald-100" : "bg-rose-100"
                }`}
              >
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className={`text-xs ${
                    is_qty_reached ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {item_index + 1}
                </Text>
              </View>

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-slate-900 text-sm ml-2"
              >
                {selected_item.item_code}
              </Text>
            </View>

            <View
              className={`px-2.5 py-1 rounded-full ${
                is_qty_reached
                  ? "bg-emerald-100"
                  : total_picked_qty > 0
                    ? "bg-amber-100"
                    : "bg-rose-100"
              }`}
            >
              <Text
                className={`text-[9px] font-bold uppercase tracking-wide ${
                  is_qty_reached
                    ? "text-emerald-700"
                    : total_picked_qty > 0
                      ? "text-amber-700"
                      : "text-rose-700"
                }`}
              >
                {is_qty_reached
                  ? "Completed"
                  : total_picked_qty > 0
                    ? "Partially Picked"
                    : "Pending"}
              </Text>
            </View>
          </View>

          {/* ITEM DESCRIPTION */}
          <Text
            style={{ fontFamily: "Outfit-Regular" }}
            className="text-slate-500 text-xs mb-3"
          >
            {selected_item.item_desc}
          </Text>

          {/* DETAILS GRID */}
          <View className="bg-slate-50 p-3 rounded-xl border border-slate-100 gap-2">
            <View className="flex-row justify-between items-center">
              <View className="flex-row items-center">
                <Package size={14} color="#64748b" />

                <Text className="text-xs text-slate-500 ml-1.5">
                  Required:{" "}
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-800"
                  >
                    {format_number(target_qty)}{" "}
                    {selected_item.uom || selected_item.unit}
                  </Text>
                </Text>
              </View>

              <View className="flex-row items-center">
                <QrCode size={14} color="#64748b" />

                <Text className="text-xs text-slate-500 ml-1.5">
                  Picks:{" "}
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sky-700"
                  >
                    {scanned_picks.length}
                  </Text>
                </Text>
              </View>
            </View>

            {/* PICKED QUANTITY */}
            <View className="flex-row items-center border-t border-slate-200/60 pt-2">
              {is_qty_reached ? (
                <CheckCircle2 size={14} color="#10b981" />
              ) : (
                <CircleX size={14} color="#e11d48" />
              )}

              <Text className="text-xs text-slate-500 ml-1.5">
                Picked Qty:{" "}
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className={
                    is_qty_reached ? "text-emerald-600" : "text-rose-600"
                  }
                >
                  {format_number(total_picked_qty)}{" "}
                  {selected_item.uom || selected_item.unit}
                </Text>
              </Text>
            </View>

            {/* REMAINING QUANTITY */}
            <View className="flex-row items-center border-t border-slate-200/60 pt-2">
              <Package size={14} color="#64748b" />

              <Text className="text-xs text-slate-500 ml-1.5">
                Remaining Qty:{" "}
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-slate-800"
                >
                  {format_number(remaining_qty)}{" "}
                  {selected_item.uom || selected_item.unit}
                </Text>
              </Text>
            </View>

            {/* PICKING METHOD COUNTS */}
            <View className="flex-row items-center border-t border-slate-200/60 pt-2">
              <View className="bg-sky-100 px-2 py-1 rounded-md">
                <Text className="text-[9px] text-sky-700 font-bold">
                  NORMAL: {normal_count}
                </Text>
              </View>

              <View className="bg-violet-100 px-2 py-1 rounded-md ml-2">
                <Text className="text-[9px] text-violet-700 font-bold">
                  BULK: {bulk_count}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* PICKING METHOD BUTTON */}
        <TouchableOpacity
          onPress={handle_change_method}
          activeOpacity={0.7}
          className="bg-sky-50 border border-sky-200 rounded-xl p-5 mb-3 flex-row items-center justify-center"
        >
          <Plus size={17} color="#0284c7" />

          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-sky-700 text-sm ml-2"
          >
            Add Picking
          </Text>
        </TouchableOpacity>

        {/* PICKED LIST HEADER */}
        <View className="mb-2 flex-row justify-between items-center">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-sm text-slate-700"
          >
            Picked List ({scanned_picks.length})
          </Text>

          <ClipboardList size={18} color="#64748b" />
        </View>

        {/* PICKED LIST */}
        <FlatList
          data={scanned_picks}
          keyExtractor={(item, index) =>
            `${item.lpn_id || item.picked_date || "pick"}-${index}`
          }
          contentContainerStyle={{ paddingBottom: 20 }}
          renderItem={({ item, index }) => {
            const is_bulk = item.picked_type === "Bulk";

            return (
              <View className="bg-white p-3.5 rounded-xl border border-slate-200/90 mb-2.5 shadow-sm">
                {/* TOP ROW */}
                <View className="flex-row justify-between items-center pb-2 border-b border-slate-100">
                  <View className="flex-1 pr-2">
                    <View className="flex-row items-center flex-wrap gap-2">
                      <View
                        className={`px-2.5 py-1 rounded-full ${
                          is_bulk ? "bg-violet-100" : "bg-sky-100"
                        }`}
                      >
                        <Text
                          style={{ fontFamily: "Outfit-Bold" }}
                          className={`text-[9px] uppercase ${
                            is_bulk ? "text-violet-700" : "text-sky-700"
                          }`}
                        >
                          {is_bulk ? "BULK" : "NORMAL"}
                        </Text>
                      </View>

                      <Text
                        style={{ fontFamily: "Outfit-Bold" }}
                        className="text-xs text-slate-800"
                      >
                        #{index + 1}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    className="bg-red-50 p-2 rounded-lg"
                    onPress={() => handle_remove_pick(index)}
                    activeOpacity={0.7}
                  >
                    <Trash2 size={18} color="#dc2626" />
                  </TouchableOpacity>
                </View>

                {/* LPN REFERENCE - BULK ONLY */}
                {is_bulk && (
                  <View className="mt-3 bg-violet-50 p-2.5 rounded-lg border border-violet-100">
                    <View className="flex-row items-center">
                      <QrCode size={14} color="#7c3aed" />

                      <Text className="text-xs text-violet-700 ml-1.5">
                        LPN Reference
                      </Text>
                    </View>

                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-xs text-violet-900 mt-1"
                    >
                      {item.lpn_id || "N/A"}
                    </Text>
                  </View>
                )}

                {/* QUANTITY */}
                <View className="mt-3 flex-row justify-between items-center">
                  <View className="bg-slate-100 px-2 py-1 rounded-md">
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-xs text-slate-700"
                    >
                      {item.item_code || selected_item.item_code}
                    </Text>
                  </View>

                  <Text className="text-xs text-slate-500">
                    Qty:{" "}
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-sky-700"
                    >
                      {format_number(item.qty ?? item.qty_base)}{" "}
                      {item.uom ||
                        item.uom_base ||
                        selected_item.uom ||
                        selected_item.unit}
                    </Text>
                  </Text>
                </View>

                {/* LOCATION - BULK */}
                {is_bulk && (
                  <View className="mt-2">
                    <Text className="text-xs text-slate-500">
                      Location:{" "}
                      <Text
                        style={{ fontFamily: "Outfit-Bold" }}
                        className="text-slate-800"
                      >
                        {item.warehouse_code || "N/A"} {item.sbin_code || "N/A"}
                      </Text>
                    </Text>
                  </View>
                )}

                {/* PICKED BY */}
                <View className="flex-row items-center mt-3 pt-2 border-t border-slate-100">
                  <User size={13} color="#94a3b8" />

                  <Text className="text-[10px] text-slate-500 ml-1.5">
                    Picked By:{" "}
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-slate-700"
                    >
                      {item.picked_by || "N/A"}
                    </Text>
                  </Text>
                </View>

                {/* PICKED DATE */}
                <View className="flex-row items-center mt-1.5">
                  <Clock size={13} color="#94a3b8" />

                  <Text className="text-[10px] text-slate-500 ml-1.5">
                    Picked Date:{" "}
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-slate-700"
                    >
                      {format_date(item.picked_date)}
                    </Text>
                  </Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View className="flex-1 mt-10 justify-center items-center px-10">
              <View className="bg-sky-100 border-2 border-sky-500 p-10 rounded-full shadow-sm mb-6">
                <Barcode size={80} color="#0284c7" />
              </View>

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-xl text-slate-900"
              >
                NO PICKS YET
              </Text>

              <Text
                style={{ fontFamily: "Outfit-Regular" }}
                className="text-slate-400 text-center mt-2 leading-5"
              >
                Select Normal Picking or Bulk Picking to start adding picked
                items.
              </Text>
            </View>
          }
        />
      </View>

      {/* =====================================================
          PICKING METHOD MODAL
      ===================================================== */}
      <Modal
        animationType="fade"
        transparent
        visible={method_modal_visible}
        onRequestClose={() => {
          set_method_modal_visible(false);
          set_selected_method("");
        }}
      >
        <View className="flex-1 bg-black/50 justify-center p-6">
          <View className="bg-white rounded-[24px] p-6 shadow-xl">
            <View className="flex-row justify-between items-center mb-2">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-lg text-slate-900"
              >
                Select Picking Method
              </Text>

              <TouchableOpacity
                onPress={() => {
                  set_method_modal_visible(false);
                }}
                className="p-1 bg-slate-100 rounded-full"
              >
                <X size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-slate-500 mb-5">
              Choose how you want to pick this item.
            </Text>

            {/* NORMAL PICKING */}
            <TouchableOpacity
              onPress={() => handle_select_method("Normal")}
              activeOpacity={0.7}
              className="bg-sky-50 border border-sky-200 p-4 rounded-2xl mb-3 flex-row items-center"
            >
              <View className="bg-sky-100 p-3 rounded-xl">
                <Package size={25} color="#0284c7" />
              </View>

              <View className="flex-1 ml-3">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-sm text-sky-800"
                >
                  Normal Picking
                </Text>

                <Text className="text-[11px] text-slate-500 mt-1">
                  Manually enter the picked quantity.
                </Text>
              </View>
            </TouchableOpacity>

            {/* BULK PICKING */}
            <TouchableOpacity
              onPress={() => handle_select_method("Bulk")}
              activeOpacity={0.7}
              className="bg-violet-50 border border-violet-200 p-4 rounded-2xl flex-row items-center"
            >
              <View className="bg-violet-100 p-3 rounded-xl">
                <Layers size={25} color="#7c3aed" />
              </View>

              <View className="flex-1 ml-3">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-sm text-violet-800"
                >
                  Bulk Picking
                </Text>

                <Text className="text-[11px] text-slate-500 mt-1">
                  Scan an LPN QR code to automatically pick its quantity.
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                set_method_modal_visible(false);
              }}
              className="bg-slate-100 py-3.5 rounded-xl items-center mt-5"
            >
              <Text className="text-slate-600 font-bold">Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          NORMAL PICKING QUANTITY MODAL
      ===================================================== */}
      <Modal
        animationType="fade"
        transparent
        visible={normal_modal_visible}
        onRequestClose={() => {
          set_method_modal_visible(false);
          set_selected_method("");
        }}
      >
        <View className="flex-1 bg-black/50 justify-center p-6">
          <View className="bg-white rounded-[24px] p-6 shadow-xl">
            <View className="flex-row justify-between items-center mb-2">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-lg text-slate-900"
              >
                Normal Picking
              </Text>

              <TouchableOpacity
                onPress={() => {
                  set_normal_modal_visible(false);
                  set_selected_method("");
                  set_normal_qty("");
                }}
                className="p-1 bg-slate-100 rounded-full"
              >
                <X size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-slate-500 mb-5">
              Enter the quantity picked by the user.
            </Text>

            {/* REMAINING QTY */}
            <View className="bg-sky-50 border border-sky-100 rounded-xl p-3 mb-4">
              <Text className="text-[10px] text-slate-500 uppercase font-bold">
                Remaining Quantity
              </Text>

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-xl text-sky-700 mt-1"
              >
                {format_number(remaining_qty)}{" "}
                {selected_item.uom || selected_item.unit}
              </Text>
            </View>

            {/* QUANTITY INPUT */}
            <Text className="text-xs font-bold text-slate-600 mb-2">
              Picked Quantity
            </Text>

            <View className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-6 flex-row items-center">
              <Package size={20} color="#94a3b8" />

              <TextInput
                placeholder="Enter quantity..."
                placeholderTextColor="#94a3b8"
                value={normal_qty}
                onChangeText={(value) => {
                  const clean_value = value.replace(/[^0-9.]/g, "");

                  // Allow only one decimal point
                  if (clean_value.split(".").length <= 2) {
                    set_normal_qty(clean_value);
                  }
                }}
                keyboardType="decimal-pad"
                className="flex-1 ml-3 text-slate-900 font-bold p-0"
              />

              <Text className="text-xs text-slate-400 font-bold">
                {selected_item.uom || selected_item.unit}
              </Text>
            </View>

            {/* BUTTONS */}
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  set_normal_modal_visible(false);
                  set_selected_method("");
                  set_normal_qty("");
                }}
                className="flex-1 bg-slate-100 py-3.5 rounded-xl items-center"
              >
                <Text className="text-slate-600 font-bold">Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handle_normal_picking}
                disabled={loading || !normal_qty.trim()}
                className={`flex-1 py-3.5 rounded-xl items-center justify-center ${
                  loading ? "bg-sky-400" : "bg-sky-600"
                }`}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-white"
                  >
                    Confirm Pick
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================================
          BULK SCANNING ACTIVE INDICATOR
          VISUAL OVERLAY ONLY - DOES NOT INTERCEPT SCANNER INPUT
      ===================================================== */}
      {selected_method === "Bulk" && (
        <View
          pointerEvents="box-none"
          className="absolute inset-0 z-40 bg-black/50 justify-center items-center px-6"
        >
          <View
            pointerEvents="auto"
            className="w-full bg-white rounded-[24px] p-6 shadow-2xl items-center"
          >
            {/* SCANNER ICON */}
            <View className="bg-violet-100 p-5 rounded-full mb-4">
              <Barcode size={48} color="#7c3aed" />
            </View>

            {/* ACTIVE STATUS */}
            <View className="flex-row items-center bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1.5 mb-3">
              <View className="w-2 h-2 rounded-full bg-emerald-500 mr-2" />

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-[10px] text-emerald-700 tracking-widest"
              >
                SCANNER ACTIVE
              </Text>
            </View>

            {/* TITLE */}
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-xl text-slate-900 text-center"
            >
              Ready to Scan LPN
            </Text>

            <Text className="text-xs text-slate-500 text-center mt-2 leading-5">
              The RF scanner is ready. Scan the LPN barcode to automatically add
              the item to your Picking List.
            </Text>

            {/* SELECTED ITEM */}
            <View className="w-full bg-violet-50 border border-violet-100 rounded-xl p-3 mt-5">
              <Text className="text-[10px] text-violet-600 font-bold uppercase tracking-wide">
                Selected Item
              </Text>

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-sm text-violet-900 mt-1"
              >
                {selected_item.item_code}
              </Text>

              <Text className="text-xs text-violet-700 mt-1">
                {selected_item.item_desc}
              </Text>
            </View>

            {/* REMAINING QUANTITY */}
            <View className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 mt-3">
              <Text className="text-[10px] text-slate-500 font-bold uppercase tracking-wide">
                Remaining Quantity
              </Text>

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-xl text-slate-900 mt-1"
              >
                {format_number(remaining_qty)}{" "}
                {selected_item.uom || selected_item.unit}
              </Text>
            </View>

            {/* SCAN INSTRUCTION */}
            <View className="flex-row items-center justify-center mt-5">
              <View className="w-2 h-2 rounded-full bg-emerald-500 mr-2" />

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-xs text-emerald-700"
              >
                Waiting for barcode scan...
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                set_selected_method("");
                set_scan_input_text("");
              }}
              activeOpacity={0.8}
              className="w-full bg-rose-50 border border-rose-200 rounded-xl py-3 mt-6 items-center"
            >
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-sm text-rose-600"
              >
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* LOADING OVERLAY */}
      {loading && (
        <View className="absolute inset-0 z-50 bg-white/70 justify-center items-center">
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      )}
    </SafeAreaView>
  );
};

export default Add_Picking;
