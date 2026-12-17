import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  Vibration,
  Alert,
  FlatList,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  Barcode,
  Keyboard,
  X,
  Trash2,
  CheckCircle2,
  QrCode,
  AlertCircle,
  Move,
  SquareArrowUp,
} from "lucide-react-native";
import { useIsFocused } from "@react-navigation/native";

import { firestore_db } from "@assets/scripts/firebase";
import { doc, getDoc, writeBatch } from "firebase/firestore";
import { get_iso_date_now } from "../../../../assets/scripts/functions/format";

const Excess_Material = ({ navigation, route }) => {
  const scanner_input_ref = useRef(null);
  const modal_input_ref = useRef(null);
  const bin_scanner_ref = useRef(null);
  const is_focused = useIsFocused();

  // ROUTE PARAMS / USER DATA
  const user_data = route?.params?.user_data || {
    first_name: "John",
    last_name: "Doe",
    username: "ADMIN",
  };

  const [loading, set_loading] = useState(false);
  const [scanned_lpns, set_scanned_lpns] = useState([]);

  // MANUAL LPN MODAL STATES
  const [modal_visible, set_modal_visible] = useState(false);
  const [manual_lpn_id, set_manual_lpn_id] = useState("");

  // BIN LOCATION STATES
  const [warehouse_code, set_warehouse_code] = useState("");
  const [sbin_code, set_sbin_code] = useState("");
  const [is_bin_modal_visible, set_is_bin_modal_visible] = useState(false);
  const [temp_warehouse, set_temp_warehouse] = useState("");
  const [temp_sbin, set_temp_sbin] = useState("");

  // 1. MAIN SCREEN CONTINUOUS HARDWARE SCANNER
  useEffect(() => {
    let focus_interval;

    if (is_focused && !modal_visible && !is_bin_modal_visible) {
      focus_interval = setInterval(() => {
        scanner_input_ref.current?.focus();
      }, 800);
    }

    return () => clearInterval(focus_interval);
  }, [is_focused, modal_visible, is_bin_modal_visible]);

  // 2. BIN MODAL CONTINUOUS HARDWARE SCANNER
  useEffect(() => {
    let focus_interval;

    if (is_bin_modal_visible) {
      focus_interval = setInterval(() => {
        bin_scanner_ref.current?.focus();
      }, 800);
    }

    return () => clearInterval(focus_interval);
  }, [is_bin_modal_visible]);

  // 3. MANUAL ENTRY MODAL AUTO-FOCUS
  useEffect(() => {
    if (modal_visible) {
      const focus_timeout = setTimeout(() => {
        modal_input_ref.current?.focus();
      }, 150);

      return () => clearTimeout(focus_timeout);
    }
  }, [modal_visible]);

  // DATE HELPERS
  const get_date_now = () => new Date();

  const format_date = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // HANDLE SCAN / SEARCH LPN
  const handle_search_lpn = async (value) => {
    const clean_id = value.trim().toUpperCase();

    if (!clean_id) return;

    const is_duplicate = scanned_lpns.some((item) => item.lpn_id === clean_id);

    if (is_duplicate) {
      Vibration.vibrate([100, 50, 100]);

      Alert.alert(
        "Duplicate Scan",
        `LPN ${clean_id} is already in the excess material list.`,
      );

      return;
    }

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const count_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        clean_id,
      );

      const count_doc_snap = await getDoc(count_doc_ref);

      if (count_doc_snap.exists()) {
        const data = count_doc_snap.data();

        // VALIDATE TRANSFER ORDER REFERENCE
        if (!String(data?.to_number_ref || "").trim()) {
          Vibration.vibrate([100, 50, 100]);

          Alert.alert(
            "Invalid Reference",
            `LPN ${clean_id} has no Transfer Order (TO) assigned. This LPN cannot be processed as excess material.`,
          );

          return;
        }

        // VALIDATE TRANSFER ORDER RECEIVED STATUS
        if (!String(data?.to_received_by || "").trim()) {
          Vibration.vibrate([100, 50, 100]);

          Alert.alert(
            "Not Yet Received",
            `LPN ${clean_id} has not been received yet. Only received LPNs can be processed as excess material.`,
          );

          return;
        }

        set_scanned_lpns((prev_items) => [
          { ...data, lpn_id: clean_id },
          ...prev_items,
        ]);

        set_modal_visible(false);
        set_manual_lpn_id("");
      } else {
        Vibration.vibrate([100, 50, 100]);

        Alert.alert(
          "Not Found",
          `LPN ${clean_id} does not exist in inventory records.`,
        );
      }
    } catch (error) {
      console.error("Excess Material LPN Scan Error: ", error);

      Alert.alert("Error", "Failed to fetch LPN information.");
    } finally {
      set_loading(false);
    }
  };

  // HANDLE MANUAL LPN ENTRY
  const handle_manual_lpn_submit = () => {
    const clean_id = manual_lpn_id.trim();

    if (!clean_id) {
      Alert.alert("Validation Error", "Please enter a valid LPN ID.");
      return;
    }

    handle_search_lpn(clean_id);
  };

  // REMOVE SCANNED LPN
  const remove_lpn_item = (lpn_id) => {
    set_scanned_lpns((prev) => prev.filter((item) => item.lpn_id !== lpn_id));

    Vibration.vibrate(30);
  };

  // HANDLE BIN SCANNING
  const handle_bin_scan = (code) => {
    const clean_code = code.trim().toUpperCase();

    if (!clean_code) return;

    Vibration.vibrate(50);

    let wh = "";
    let bin = "";

    if (clean_code.includes("_")) {
      const parts = clean_code.split("_");

      wh = parts[0];
      bin = parts.slice(1).join("_");
    } else if (clean_code.includes("/")) {
      const parts = clean_code.split("/");

      wh = parts[0];
      bin = parts.slice(1).join("/");
    } else {
      wh = warehouse_code || "WH01";
      bin = clean_code;
    }

    set_temp_warehouse(wh);
    set_temp_sbin(bin);
  };

  // CONFIRM BIN LOCATION
  const handle_confirm_bin = () => {
    if (!temp_warehouse || !temp_sbin) return;

    set_warehouse_code(temp_warehouse);
    set_sbin_code(temp_sbin);

    set_is_bin_modal_visible(false);

    set_temp_warehouse("");
    set_temp_sbin("");

    Vibration.vibrate(50);
  };

  // MAIN PROCESS EXCESS MATERIAL TRANSACTION
  const handle_excess_material = async () => {
    if (scanned_lpns.length === 0) {
      Alert.alert(
        "Empty List",
        "Please scan at least one LPN to process excess material.",
      );

      return;
    }

    if (!warehouse_code || !sbin_code) {
      Alert.alert(
        "Missing Bin Location",
        "Please scan and assign a target Storage Bin location before processing.",
      );

      return;
    }

    // VALIDATE TRANSFER ORDER REFERENCE
    const invalid_lpns = scanned_lpns.filter(
      (item) => !String(item?.to_number_ref || "").trim(),
    );

    if (invalid_lpns.length > 0) {
      Alert.alert(
        "Missing Transfer Order",
        `The following LPN(s) do not have a Transfer Order reference:\n\n${invalid_lpns
          .map((item) => item.lpn_id)
          .join(", ")}\n\nPlease check the inventory records.`,
      );

      return;
    }

    set_loading(true);

    const timestamp_str = format_date(get_date_now());

    const current_time_str = new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date());

    const full_name =
      `${user_data?.first_name || ""} ${user_data?.last_name || ""}`.trim() ||
      "N/A";

    const current_user = String(user_data?.username || "ADMIN");

    const target_warehouse = String(warehouse_code).toUpperCase();
    const target_sbin = String(sbin_code).toUpperCase();

    try {
      const batch = writeBatch(firestore_db);

      // GROUP SCANNED LPNs BY THEIR TO_NUMBER_REF
      const items_by_to = scanned_lpns.reduce((acc, item) => {
        const to_number = String(item.to_number_ref).trim();

        if (!acc[to_number]) {
          acc[to_number] = [];
        }

        acc[to_number].push(item);

        return acc;
      }, {});

      // 1. UPDATE TBL_INVENTORY_COUNT
      for (const item of scanned_lpns) {
        const target_lpn_id = String(item.lpn_id);

        const unix_timestamp = Math.floor(Date.now() / 1000);

        const count_doc_ref = doc(
          firestore_db,
          "DB1_ERP_SYSTEM",
          "TBL_INVENTORY_COUNT",
          "DATA",
          target_lpn_id,
        );

        batch.update(count_doc_ref, {
          warehouse_code: target_warehouse,
          sbin_code: target_sbin,

          update_date: String(timestamp_str),
          update_by: full_name,

          // CLEAR TRANSFER ORDER REFERENCES
          to_dispatched_by: "",
          to_number_ref: "",
          to_picked_by: "",
          to_picked_date: "",
          to_received_by: "",
          to_received_date: "",
          to_sbin_code: "",
          to_warehouse_code: "",
        });

        // 2. AUDIT LOG - TBL_INVENTORY_HISTORY
        const history_doc_id = `${unix_timestamp}_EXCESS_MATERIAL_${target_lpn_id}_${current_user}`;

        const history_entry = {
          batch_code: String(item?.batch_code || ""),
          created_by: String(item?.created_by || ""),
          creation_date: String(item?.creation_date || ""),
          expiry_date: String(item?.expiry_date || ""),
          gr_number: String(item?.gr_number || ""),

          item_code: String(item?.item_code || "").toUpperCase(),
          item_desc: String(item?.item_desc || ""),

          lpn_id: target_lpn_id,
          lpn_status: String(item?.lpn_status || "Available"),

          mfg_date: String(item?.mfg_date || ""),
          plant_code: String(item?.plant_code || "PL01"),
          po_number: String(item?.po_number || ""),

          qty_base: Number(item?.qty_base ?? 0),
          qty_in_kg: Number(item?.qty_in_kg ?? 0),

          sbin_code: target_sbin,
          sloc_code: String(item?.sloc_code || ""),
          stype_code: String(item?.stype_code || "BULK"),

          uom_base: String(item?.uom_base || "").toUpperCase(),

          uom_display: String(
            item?.uom_display || item?.uom_base || "",
          ).toUpperCase(),

          warehouse_code: target_warehouse,

          update_date: String(timestamp_str),
          update_time: current_time_str,
          update_by: full_name,

          transaction_type: "EXCESS_MATERIAL",

          from_batch_code: String(item?.batch_code || ""),
          from_expiry_date: String(item?.expiry_date || ""),
          from_gr_number: String(item?.gr_number || ""),
          from_item_code: String(item?.item_code || ""),
          from_lpn_id: target_lpn_id,
          from_lpn_status: String(item?.lpn_status || "Available"),
          from_mfg_date: String(item?.mfg_date || ""),
          from_po_number: String(item?.po_number || ""),
          from_qty_base: Number(item?.qty_base ?? 0),
          from_qty_in_kg: Number(item?.qty_in_kg ?? 0),
          from_sbin_code: String(item?.sbin_code || ""),
          from_uom_base: String(item?.uom_base || ""),
          from_uom_display: String(item?.uom_display || ""),
          from_warehouse_code: String(item?.warehouse_code || ""),
        };

        const history_doc_ref = doc(
          firestore_db,
          "DB1_ERP_SYSTEM",
          "TBL_INVENTORY_HISTORY",
          "DATA",
          history_doc_id,
        );

        batch.set(history_doc_ref, history_entry);
      }

      // 3. UPDATE TBL_TRANSFER_ORDER FOR EACH AFFECTED TO_NUMBER
      for (const to_number of Object.keys(items_by_to)) {
        const to_ref = doc(
          firestore_db,
          "DB1_ERP_SYSTEM",
          "TBL_TRANSFER_ORDER",
          "DATA",
          to_number,
        );

        const to_snap = await getDoc(to_ref);

        if (!to_snap.exists()) {
          throw new Error(`Transfer Order ${to_number} does not exist.`);
        }

        const to_data = to_snap.data();

        const scanned_lpns_in_this_to = items_by_to[to_number];

        const scanned_lpn_ids = scanned_lpns_in_this_to.map((item) =>
          String(item.lpn_id),
        );

        // UPDATE MATCHING LPNs INSIDE TRANSFER_LIST / LPN_LIST
        const matched_lpn_ids = [];

        const updated_transfer_list = (to_data.transfer_list || []).map(
          (transfer_item) => {
            const current_lpn_list = transfer_item.lpn_list || [];

            const updated_lpn_list = current_lpn_list.map((lpn) => {
              if (scanned_lpn_ids.includes(String(lpn.lpn_id))) {
                matched_lpn_ids.push(String(lpn.lpn_id));

                return {
                  ...lpn,

                  to_excess_by: full_name,
                  to_excess_date: get_iso_date_now(),

                  warehouse_code: target_warehouse,
                  sbin_code: target_sbin,
                };
              }

              return lpn;
            });

            return {
              ...transfer_item,
              lpn_list: updated_lpn_list,
            };
          },
        );

        // VALIDATE THAT ALL SCANNED LPNs EXIST IN THE TRANSFER ORDER
        const unmatched_lpns = scanned_lpn_ids.filter(
          (lpn_id) => !matched_lpn_ids.includes(lpn_id),
        );

        if (unmatched_lpns.length > 0) {
          throw new Error(
            `The following LPN(s) were not found in Transfer Order ${to_number}: ${unmatched_lpns.join(", ")}`,
          );
        }

        // UPDATE TRANSFER ORDER DOCUMENT
        batch.update(to_ref, {
          transfer_list: updated_transfer_list,

          to_excess_by: full_name,
          to_excess_date: get_iso_date_now(),

          warehouse_code: target_warehouse,
          sbin_code: target_sbin,
        });
      }

      // COMMIT ALL CHANGES TO FIRESTORE AT ONCE
      await batch.commit();

      Vibration.vibrate([50, 100, 50]);

      Alert.alert(
        "Success",
        `${scanned_lpns.length} LPN(s) successfully processed as excess material and transferred to ${target_warehouse} ${target_sbin}.`,
        [
          {
            text: "OK",
            onPress: () => {
              set_scanned_lpns([]);
              set_warehouse_code("");
              set_sbin_code("");
            },
          },
        ],
      );
    } catch (error) {
      console.error("Excess Material Transaction Error: ", error);

      Alert.alert(
        "Transaction Error",
        error?.message ||
          "Failed to update database. Please check connection and try again.",
      );
    } finally {
      set_loading(false);
    }
  };

  // RENDER LPN ITEM
  const render_lpn_item = ({ item, index }) => (
    <View className="bg-white mx-6 rounded-xl border border-slate-200 mb-2 shadow-sm overflow-hidden">
      {/* TOP SECTION */}
      <View className="p-3.5 pb-2.5 flex-row items-start">
        <View className="bg-slate-50 w-7 h-7 rounded-md items-center justify-center mr-3 border border-slate-200/60 mt-0.5">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-[11px] text-slate-400"
          >
            {index + 1}
          </Text>
        </View>

        <View className="flex-1 pr-2">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-orange-600 text-[14px] uppercase tracking-wide"
          >
            {item?.lpn_id || "-"}
          </Text>

          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-slate-800 text-xs mt-0.5"
          >
            {item?.item_code || "-"}
          </Text>

          <Text
            style={{ fontFamily: "Outfit-Medium" }}
            className="text-slate-500 text-xs"
            numberOfLines={1}
          >
            {item?.item_desc || "No Description"}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => remove_lpn_item(item.lpn_id)}
          className="p-2 bg-rose-50 rounded-lg border border-rose-100"
          activeOpacity={0.7}
        >
          <Trash2 size={14} color="#e11d48" />
        </TouchableOpacity>
      </View>

      <View className="border-t border-slate-100 mx-3.5" />

      {/* BOTTOM SECTION */}
      <View className="px-3.5 py-2.5 flex-row items-center justify-between bg-slate-50/50">
        <View className="flex-row items-center bg-slate-100 px-2 py-0.5 rounded border border-slate-200/50">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-slate-600 text-[10px] uppercase tracking-wide"
          >
            Location: {item?.warehouse_code || "-"} {item?.sbin_code || "-"}
          </Text>
        </View>

        <Text
          style={{ fontFamily: "Outfit-Bold" }}
          className="text-orange-700 text-xs bg-orange-50 px-2 py-0.5 rounded border border-orange-100"
        >
          {item?.qty_base?.toLocaleString()} {item?.uom_base || ""}
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {loading && (
        <View className="absolute inset-0 z-50 bg-white/60 justify-center items-center">
          <ActivityIndicator size="large" color="#f97316" />
        </View>
      )}

      {/* HIDDEN MAIN SCANNER INPUT */}
      <TextInput
        ref={scanner_input_ref}
        showSoftInputOnFocus={false}
        style={{ opacity: 0, height: 0, position: "absolute" }}
        onSubmitEditing={(e) => {
          const code = e.nativeEvent.text;

          if (code) {
            handle_search_lpn(code);
            scanner_input_ref.current?.clear();
          }
        }}
        blurOnSubmit={false}
        autoFocus={true}
      />

      {/* HEADER DESIGN */}
      <View className="px-6 pb-4 flex-row items-center border-b border-slate-100">
        <TouchableOpacity onPress={() => navigation.goBack()} className="p-2">
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>

        <View className="ml-2 flex-1">
          <Text style={{ fontFamily: "Outfit-Bold" }} className="text-xl">
            Excess Material
          </Text>

          <Text className="text-slate-500 text-xs">
            Scan LPNs & assign excess material storage bin
          </Text>
        </View>

        <SquareArrowUp size={24} color="#f97316" />
      </View>

      {/* MAIN CONTENT AREA */}
      <View className="flex-1 bg-slate-50">
        {scanned_lpns.length === 0 ? (
          /* EMPTY STATE */
          <View className="flex-1 justify-center items-center px-10">
            <View className="bg-orange-100 border-2 border-orange-500 p-10 rounded-full shadow-sm mb-6">
              <Barcode size={100} color="#f97316" />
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
              Scan LPN QR codes continuously to populate the excess material
              queue.
            </Text>

            <TouchableOpacity
              onPress={() => set_modal_visible(true)}
              activeOpacity={0.7}
              className="mt-8 bg-orange-50 border border-orange-200 px-6 py-3.5 rounded-2xl flex-row items-center"
            >
              <Keyboard size={18} color="#f97316" />

              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-orange-700 text-sm ml-2"
              >
                Manual LPN Entry
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* LIST VIEW */
          <FlatList
            data={scanned_lpns}
            keyExtractor={(item) => item.lpn_id}
            renderItem={render_lpn_item}
            contentContainerStyle={{
              paddingTop: 16,
              paddingBottom: 120,
            }}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View className="px-6 pb-2 flex-row justify-between items-center">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-slate-500 text-xs uppercase tracking-[1px]"
                >
                  Scanned LPN List ({scanned_lpns.length})
                </Text>

                <TouchableOpacity
                  onPress={() => set_modal_visible(true)}
                  className="flex-row items-center bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-100"
                >
                  <Keyboard size={14} color="#f97316" />

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-orange-700 text-[11px] ml-1"
                  >
                    Manual LPN
                  </Text>
                </TouchableOpacity>
              </View>
            }
            ListFooterComponent={
              <View className="px-6 mt-4">
                {/* STORAGE LOCATION METRICS */}
                <View className="p-4 bg-white border border-slate-200 rounded-2xl mb-4 shadow-sm">
                  <View className="flex-row justify-between items-center mb-3">
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-xs text-slate-700 uppercase tracking-wider"
                    >
                      Target Bin Location Assignment
                    </Text>
                  </View>

                  <View className="flex-row gap-3 mb-4">
                    <View className="flex-1 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                      <Text className="text-[9px] font-bold text-slate-500 mb-1">
                        WAREHOUSE
                      </Text>

                      <Text className="text-sm font-black text-slate-800">
                        {warehouse_code || "---"}
                      </Text>
                    </View>

                    <View className="flex-1 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                      <Text className="text-[9px] font-bold text-slate-500 mb-1">
                        STORAGE BIN
                      </Text>

                      <Text className="text-sm font-black text-slate-800">
                        {sbin_code || "---"}
                      </Text>
                    </View>
                  </View>

                  {/* BIN SCANNING ACTION BUTTON */}
                  <TouchableOpacity
                    onPress={() => set_is_bin_modal_visible(true)}
                    className="bg-orange-600 py-4 rounded-xl flex-row justify-center items-center"
                    activeOpacity={0.8}
                  >
                    <QrCode size={18} color="white" />

                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-white ml-2 text-sm"
                    >
                      Scan New Bin Location
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            }
          />
        )}
      </View>

      {/* FLOATING ACTION BOTTOM BAR */}
      {scanned_lpns.length > 0 && (
        <View className="absolute bottom-0 inset-x-0 bg-white border-t border-slate-200 px-6 py-4 flex-row items-center space-x-3 gap-3">
          <TouchableOpacity
            onPress={() => {
              Alert.alert(
                "Clear Queue",
                "Are you sure you want to drop all currently scanned LPNs?",
                [
                  {
                    text: "Cancel",
                    style: "cancel",
                  },
                  {
                    text: "Yes, Clear All",
                    style: "destructive",
                    onPress: () => {
                      set_scanned_lpns([]);
                      set_warehouse_code("");
                      set_sbin_code("");
                    },
                  },
                ],
              );
            }}
            className="flex-1 bg-slate-100 py-4 rounded-2xl items-center"
          >
            <Text className="text-slate-600 font-bold">Clear All</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handle_excess_material}
            disabled={!warehouse_code || !sbin_code || loading}
            className={`flex-[2] py-4 rounded-2xl flex-row items-center justify-center ${
              !warehouse_code || !sbin_code || loading
                ? "bg-orange-300"
                : "bg-orange-600"
            }`}
          >
            <CheckCircle2 size={18} color="#ffffff" />

            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-white ml-2"
            >
              Process Excess ({scanned_lpns.length})
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* MANUAL LPN ENTRY MODAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={modal_visible}
        onRequestClose={() => set_modal_visible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 bg-black/50 justify-center p-6"
        >
          <View className="bg-white rounded-[24px] p-6 shadow-xl">
            <View className="flex-row justify-between items-center mb-4">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-lg text-slate-900"
              >
                Manual LPN Entry
              </Text>

              <TouchableOpacity
                onPress={() => {
                  set_modal_visible(false);
                  set_manual_lpn_id("");
                }}
                className="p-1 bg-slate-100 rounded-full"
              >
                <X size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            <Text className="text-xs text-slate-500 mb-4">
              Manually type the License Plate Number (LPN) for excess material
              processing.
            </Text>

            <View className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 mb-6 flex-row items-center">
              <Barcode size={20} color="#94a3b8" />

              <TextInput
                ref={modal_input_ref}
                placeholder="Enter LPN ID..."
                placeholderTextColor="#94a3b8"
                value={manual_lpn_id}
                onChangeText={set_manual_lpn_id}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                onSubmitEditing={handle_manual_lpn_submit}
                className="flex-1 ml-3 text-slate-900 font-medium p-0"
              />
            </View>

            <View className="flex-row space-x-3 gap-3">
              <TouchableOpacity
                onPress={() => {
                  set_modal_visible(false);
                  set_manual_lpn_id("");
                }}
                className="flex-1 bg-slate-100 py-3.5 rounded-xl items-center"
              >
                <Text className="text-slate-600 font-bold">Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handle_manual_lpn_submit}
                disabled={loading || !manual_lpn_id.trim()}
                className={`flex-1 py-3.5 rounded-xl items-center justify-center flex-row ${
                  loading ? "bg-orange-400" : "bg-orange-600"
                }`}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-white"
                  >
                    Validate LPN
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* MODAL SCANNING WINDOW FOR BIN LOCATION */}
      <Modal
        visible={is_bin_modal_visible}
        transparent
        animationType="fade"
        onRequestClose={() => set_is_bin_modal_visible(false)}
      >
        <View className="flex-1 bg-black/70 justify-center items-center px-6">
          <TextInput
            ref={bin_scanner_ref}
            showSoftInputOnFocus={false}
            style={{
              opacity: 0,
              height: 0,
              position: "absolute",
            }}
            onSubmitEditing={(e) => {
              const code = e.nativeEvent.text;

              if (code) {
                handle_bin_scan(code);
                bin_scanner_ref.current?.clear();
              }
            }}
            blurOnSubmit={false}
          />

          <View className="bg-white w-full rounded-[30px] p-6 items-center max-w-sm shadow-2xl">
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-xl text-slate-900 mb-1"
            >
              Scan Bin Location QR
            </Text>

            <Text className="text-slate-400 text-xs text-center mb-6 px-4">
              Aim your hardware scanner at the Storage Bin label now.
            </Text>

            <View className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 mb-6">
              {temp_warehouse && temp_sbin ? (
                <View className="items-center py-2">
                  <CheckCircle2 size={40} color="#10b981" />

                  <Text className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-2">
                    Detected Location
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-lg text-emerald-600 mt-2"
                  >
                    {temp_warehouse}
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-lg text-emerald-600"
                  >
                    {temp_sbin}
                  </Text>
                </View>
              ) : (
                <View className="items-center py-6">
                  <AlertCircle size={40} color="#94a3b8" />

                  <Text className="text-xs text-slate-400 font-bold tracking-wide mt-2">
                    SCAN BIN LOCATION...
                  </Text>
                </View>
              )}
            </View>

            <View className="flex-row gap-3 w-full">
              <TouchableOpacity
                onPress={() => {
                  set_is_bin_modal_visible(false);
                  set_temp_warehouse("");
                  set_temp_sbin("");
                }}
                className="flex-1 bg-slate-100 py-4 rounded-xl justify-center items-center"
              >
                <Text className="text-slate-500 font-bold text-sm">Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handle_confirm_bin}
                disabled={!temp_warehouse || !temp_sbin}
                style={{
                  opacity: temp_warehouse && temp_sbin ? 1 : 0.5,
                }}
                className="flex-1 bg-emerald-600 py-4 rounded-xl justify-center items-center"
              >
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-white text-sm"
                >
                  Confirm
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Excess_Material;
