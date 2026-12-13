import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Vibration,
  Alert,
  ScrollView,
  ActivityIndicator,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  Search,
  Barcode,
  Keyboard,
  X,
  FileText,
  User,
  Package,
  ChevronRight,
  CheckCircle2,
  CircleX,
  ClipboardList,
  CalendarDays,
  Layers,
  ClipboardCheck,
} from "lucide-react-native";
import { useIsFocused } from "@react-navigation/native";

import { firestore_db } from "@assets/scripts/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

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

const Picking = ({ navigation, route }) => {
  const { user_data } = route.params || {};

  const scanner_input_ref = useRef(null);
  const modal_input_ref = useRef(null);
  const isFocused = useIsFocused();

  const [loading, set_loading] = useState(false);
  const [pick_data, set_pick_data] = useState(null);

  const [modal_visible, set_modal_visible] = useState(false);
  const [manual_pick_number, set_manual_pick_number] = useState("");

  // =====================================================
  // RF SCANNER AUTO FOCUS
  // =====================================================

  useEffect(() => {
    let focus_interval = null;

    if (isFocused && !modal_visible) {
      focus_interval = setInterval(() => {
        scanner_input_ref.current?.focus();
      }, 1000);
    }

    return () => {
      if (focus_interval) clearInterval(focus_interval);
    };
  }, [isFocused, modal_visible]);

  useEffect(() => {
    if (modal_visible) {
      const timeout = setTimeout(() => {
        modal_input_ref.current?.focus();
      }, 150);

      return () => clearTimeout(timeout);
    }
  }, [modal_visible]);

  // =====================================================
  // SEARCH PICKING LIST
  // =====================================================

  const handle_search = async (value) => {
    const clean_id = value.trim();

    if (!clean_id) return;

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const data_collection_ref = collection(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_PICKING",
        "DATA",
      );

      const q = query(
        data_collection_ref,
        where("pick_number", "==", clean_id),
      );

      const query_snapshot = await getDocs(q);

      if (!query_snapshot.empty) {
        const first_doc = query_snapshot.docs[0];
        const fetched_data = first_doc.data();

        if (!Array.isArray(fetched_data.item_list)) {
          throw new Error("Invalid Picking List item data.");
        }

        set_pick_data({
          ...fetched_data,
          _firestore_doc_id: first_doc.id,
        });

        set_modal_visible(false);
        set_manual_pick_number("");
      } else {
        Vibration.vibrate([100, 50, 100]);

        Alert.alert(
          "Not Found",
          `Picking List ${clean_id} does not exist in the records.`,
        );
      }
    } catch (error) {
      console.error("Search Picking List Error:", error);

      Alert.alert(
        "Error",
        error.message || "Failed to fetch Picking List information.",
      );
    } finally {
      set_loading(false);
    }
  };

  const handle_manual_submit = () => {
    const clean_id = manual_pick_number.trim();

    if (!clean_id) {
      Alert.alert(
        "Validation Error",
        "Please enter a valid Picking List Number.",
      );
      return;
    }

    handle_search(clean_id);
  };

  // =====================================================
  // SELECT ITEM
  // =====================================================

  const handle_item_press = (selected_item, index) => {
    Vibration.vibrate(30);

    navigation.navigate("add_picking", {
      user_data,
      pick_number: pick_data.pick_number,
      pick_id: pick_data.id,
      selected_item,
      item_index: index,

      onReturn: (updated_picked_list) => {
        set_pick_data((prev_data) => {
          if (!prev_data) return null;

          const updated_item_list = prev_data.item_list.map((item, idx) => {
            if (idx === index) {
              return {
                ...item,
                picked_list: updated_picked_list,
              };
            }

            return item;
          });

          return {
            ...prev_data,
            item_list: updated_item_list,
          };
        });
      },
    });
  };

  // =====================================================
  // ITEM STATUS COMPUTATION
  // =====================================================

  const get_item_status = (item) => {
    const picked_qty = get_picked_qty(item.picked_list || []);

    const target_qty = Number(
      item.qty_issued ?? item.qty ?? item.qty_original ?? 0,
    );

    if (target_qty > 0 && picked_qty >= target_qty) {
      return "Completed";
    }

    if (picked_qty > 0) {
      return "Partially Picked";
    }

    return "Pending";
  };

  const total_items = pick_data?.item_list?.length || 0;

  const completed_items =
    pick_data?.item_list?.filter(
      (item) => get_item_status(item) === "Completed",
    ).length || 0;

  const total_picked_items =
    pick_data?.item_list?.filter(
      (item) => get_picked_qty(item.picked_list || []) > 0,
    ).length || 0;

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {loading && (
        <View className="absolute inset-0 z-50 bg-white/60 justify-center items-center">
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      )}

      {/* HIDDEN RF SCANNER INPUT */}
      <TextInput
        ref={scanner_input_ref}
        showSoftInputOnFocus={false}
        style={{
          opacity: 0,
          height: 0,
          position: "absolute",
        }}
        onSubmitEditing={(event) => {
          const code = event.nativeEvent.text;

          if (code) {
            handle_search(code);
            scanner_input_ref.current?.clear();
          }
        }}
        blurOnSubmit={false}
        autoFocus
      />

      {/* HEADER */}
      <View className="px-6 pb-4 flex-row items-center border-b border-slate-100">
        <TouchableOpacity onPress={() => navigation.goBack()} className="p-2">
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>

        <View className="ml-2 flex-1">
          <Text style={{ fontFamily: "Outfit-Bold" }} className="text-xl">
            Picking
          </Text>

          <Text className="text-slate-500 text-xs">
            Scan Picking List QR code or enter details manually
          </Text>
        </View>

        <ClipboardCheck size={24} color="#0284c7" />
      </View>

      {/* MAIN CONTENT */}
      <View className="flex-1 bg-slate-50">
        {!pick_data ? (
          /* EMPTY STATE */
          <View className="flex-1 justify-center items-center px-10">
            <View className="bg-sky-100 border-2 border-sky-500 p-10 rounded-full shadow-sm mb-6">
              <Barcode size={100} color="#0284c7" />
            </View>

            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-xl text-slate-900"
            >
              READY TO SCAN
            </Text>

            <Text
              style={{ fontFamily: "Outfit-Regular" }}
              className="text-slate-400 text-center mt-2 leading-5"
            >
              Please point your RF Gun scanner at the Picking List QR code or
              use manual search.
            </Text>

            <TouchableOpacity
              onPress={() => set_modal_visible(true)}
              activeOpacity={0.7}
              className="mt-8 bg-sky-50 border border-sky-200 px-6 py-3.5 rounded-2xl flex-row items-center"
            >
              <Keyboard size={18} color="#0284c7" />

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-sky-700 text-sm ml-2"
              >
                Manual Search Picking List
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* PICKING LIST DATA */
          <ScrollView
            className="flex-1 py-6"
            showsVerticalScrollIndicator={false}
          >
            {/* PICKING LIST HEADER CARD */}
            <View className="bg-white mx-6 p-6 rounded-2xl border border-slate-300 mb-4 shadow-sm">
              <View className="flex-row justify-between items-start mb-5">
                <View className="flex-1 pr-2">
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sky-600 text-[10px] uppercase tracking-[1px] mb-1"
                  >
                    Picking List Number
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sm text-slate-900"
                  >
                    {pick_data.pick_number}
                  </Text>
                </View>

                <View className="px-3.5 py-1.5 rounded-full bg-sky-100">
                  <Text className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
                    {pick_data.pick_type || "Standard"}
                  </Text>
                </View>
              </View>

              {/* PICK TYPE / CREATED BY */}
              <View className="flex-row gap-3 mb-4">
                <View className="flex-1 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <ClipboardList size={16} color="#0284c7" />

                  <Text className="text-[9px] text-slate-400 font-bold uppercase mt-2">
                    Picking Type
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-900 text-xs mt-0.5"
                  >
                    {pick_data.pick_type || "N/A"}
                  </Text>
                </View>

                <View className="flex-1 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                  <User size={16} color="#f59e0b" />

                  <Text className="text-[9px] text-slate-400 font-bold uppercase mt-2">
                    Created By
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-900 text-xs mt-0.5"
                    numberOfLines={2}
                  >
                    {pick_data.created_by || "N/A"}
                  </Text>
                </View>
              </View>

              {/* DATE INFORMATION */}
              <View className="border-t border-slate-100 pt-3 gap-3">
                <View className="flex-row justify-between items-center">
                  <View className="flex-row items-center">
                    <CalendarDays size={13} color="#94a3b8" />
                    <Text className="text-slate-400 text-xs ml-2">
                      Date Needed:
                    </Text>
                  </View>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-700 text-xs"
                  >
                    {pick_data.date_needed || "N/A"}
                  </Text>
                </View>

                <View className="flex-row justify-between items-center">
                  <Text className="text-slate-400 text-xs">Creation Date:</Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-700 text-xs"
                  >
                    {format_date(pick_data.creation_date)}
                  </Text>
                </View>

                <View className="flex-row justify-between items-center">
                  <Text className="text-slate-400 text-xs">Posted Date:</Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-700 text-xs"
                  >
                    {format_date(pick_data.posted_date)}
                  </Text>
                </View>

                <View className="flex-row justify-between items-center">
                  <Text className="text-slate-400 text-xs">Posted By:</Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-slate-700 text-xs"
                  >
                    {pick_data.posted_by || "N/A"}
                  </Text>
                </View>
              </View>
            </View>

            {/* PICKING PROGRESS */}
            <View className="bg-white mx-6 p-4 rounded-2xl border border-slate-200 mb-5 shadow-sm">
              <View className="flex-row justify-between items-center mb-3">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-slate-800 text-xs"
                >
                  Picking Progress
                </Text>

                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-sky-700 text-xs"
                >
                  {completed_items} / {total_items} Items
                </Text>
              </View>

              <View className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <View
                  className="h-full bg-sky-500 rounded-full"
                  style={{
                    width: `${
                      total_items > 0
                        ? (completed_items / total_items) * 100
                        : 0
                    }%`,
                  }}
                />
              </View>

              <View className="flex-row justify-between mt-3">
                <Text className="text-[10px] text-slate-500">
                  Items with picks: {total_picked_items}
                </Text>

                <Text className="text-[10px] text-slate-500">
                  Remaining: {total_items - completed_items}
                </Text>
              </View>
            </View>

            {/* ITEM LIST HEADER */}
            <View className="mx-6 mb-3 mt-2 flex-row justify-between items-center">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-slate-900 text-md uppercase tracking-wider"
              >
                Item List ({total_items})
              </Text>

              <Package size={18} color="#64748b" />
            </View>

            {/* ITEM CARDS */}
            <View className="mx-6 space-y-3 mb-6 gap-3">
              {pick_data.item_list.map((item, index) => {
                const picked_list = item.picked_list || [];

                const picked_qty = get_picked_qty(picked_list);

                const target_qty = Number(
                  item.qty_issued ?? item.qty ?? item.qty_original ?? 0,
                );

                const is_qty_reached =
                  target_qty > 0 && picked_qty >= target_qty;

                const current_status = get_item_status(item);

                const border_color = is_qty_reached
                  ? "border-emerald-400"
                  : picked_qty > 0
                    ? "border-amber-400"
                    : "border-rose-300";

                const status_bg = is_qty_reached
                  ? "bg-emerald-100"
                  : picked_qty > 0
                    ? "bg-amber-100"
                    : "bg-rose-100";

                const status_text = is_qty_reached
                  ? "text-emerald-700"
                  : picked_qty > 0
                    ? "text-amber-700"
                    : "text-rose-700";

                const normal_count = picked_list.filter(
                  (pick) => pick.picked_type === "Normal",
                ).length;

                const bulk_count = picked_list.filter(
                  (pick) => pick.picked_type === "Bulk",
                ).length;

                return (
                  <TouchableOpacity
                    key={item.row_id || index}
                    activeOpacity={0.7}
                    onPress={() => handle_item_press(item, index)}
                    className={`bg-white p-4 rounded-2xl border ${border_color} shadow-sm`}
                  >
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
                              is_qty_reached
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {index + 1}
                          </Text>
                        </View>

                        <Text
                          style={{ fontFamily: "Outfit-Bold" }}
                          className="text-slate-900 text-sm ml-2"
                        >
                          {item.item_code}
                        </Text>
                      </View>

                      <View className={`px-2.5 py-1 rounded-full ${status_bg}`}>
                        <Text
                          className={`text-[9px] font-bold uppercase tracking-wide ${status_text}`}
                        >
                          {current_status}
                        </Text>
                      </View>
                    </View>

                    {/* ITEM DESCRIPTION */}
                    <Text
                      style={{ fontFamily: "Outfit-Regular" }}
                      className="text-slate-500 text-xs mb-3"
                    >
                      {item.item_desc}
                    </Text>

                    {/* ITEM DETAILS */}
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
                              {item.uom || item.unit}
                            </Text>
                          </Text>
                        </View>

                        <View className="flex-row items-center">
                          <Layers size={14} color="#64748b" />

                          <Text className="text-xs text-slate-500 ml-1.5">
                            Picks:{" "}
                            <Text
                              style={{ fontFamily: "Outfit-Bold" }}
                              className="text-slate-800"
                            >
                              {picked_list.length}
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
                              is_qty_reached
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }
                          >
                            {format_number(picked_qty)} {item.uom || item.unit}
                          </Text>
                        </Text>
                      </View>

                      {/* NORMAL / BULK COUNT */}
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

                    {/* FOOTER */}
                    <View className="flex-row items-center justify-end mt-2 pt-1">
                      <Text
                        style={{ fontFamily: "Outfit-Bold" }}
                        className="text-[11px] text-slate-500 mr-0.5"
                      >
                        Tap to Manage Picking
                      </Text>

                      <ChevronRight size={14} color="#64748b" />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ACTION BUTTONS */}
            <View className="px-6 space-y-3 mb-10 gap-3">
              <TouchableOpacity
                onPress={() => set_pick_data(null)}
                activeOpacity={0.7}
                className="bg-white border border-slate-300 py-4 rounded-2xl items-center flex-row justify-center"
              >
                <Barcode size={20} color="#64748b" />

                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="ml-2 text-slate-600"
                >
                  Scan Another Picking List
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => set_modal_visible(true)}
                activeOpacity={0.7}
                className="bg-sky-50 border border-sky-200 px-6 py-4 rounded-2xl flex-row justify-center items-center"
              >
                <Keyboard size={18} color="#0284c7" />

                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-sky-700 text-sm ml-2"
                >
                  Manual Search Picking List
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </View>

      {/* MANUAL SEARCH MODAL */}
      <Modal
        animationType="fade"
        transparent
        visible={modal_visible}
        onRequestClose={() => set_modal_visible(false)}
      >
        <View className="flex-1 bg-black/50 justify-center p-6">
          <View className="bg-white rounded-[24px] p-6 shadow-xl">
            <View className="flex-row justify-between items-center mb-4">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-lg text-slate-900"
              >
                Manual Picking List Lookup
              </Text>

              <TouchableOpacity
                onPress={() => {
                  set_modal_visible(false);
                  set_manual_pick_number("");
                }}
                className="p-1 bg-slate-100 rounded-full"
              >
                <X size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-slate-500 mb-4">
              Enter the exact Picking List Number (e.g., PL-2026-00001).
            </Text>

            <View className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-6 flex-row items-center">
              <Barcode size={20} color="#94a3b8" />

              <TextInput
                ref={modal_input_ref}
                placeholder="Enter Picking List Number..."
                placeholderTextColor="#94a3b8"
                value={manual_pick_number}
                onChangeText={set_manual_pick_number}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                onSubmitEditing={handle_manual_submit}
                className="flex-1 ml-3 text-slate-900 font-medium p-0"
              />
            </View>

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  set_modal_visible(false);
                  set_manual_pick_number("");
                }}
                className="flex-1 bg-slate-100 py-3.5 rounded-xl items-center"
              >
                <Text className="text-slate-600 font-bold">Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handle_manual_submit}
                disabled={loading || !manual_pick_number.trim()}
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
                    Search
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Picking;
