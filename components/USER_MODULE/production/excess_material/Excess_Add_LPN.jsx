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
  KeyboardAvoidingView,
  Platform,
  InteractionManager,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  CheckCircle2,
  QrCode,
  ChevronDown,
  Barcode,
  RotateCcw,
} from "lucide-react-native";

import { firestore_db } from "@assets/scripts/firebase";
import { doc, getDoc, writeBatch, arrayUnion } from "firebase/firestore";

import { format_date, get_date_now } from "@assets/scripts/functions/format";
import { get_iso_date_now } from "../../../../assets/scripts/functions/format";

import { use_item_master } from "@assets/scripts/functions/item_master_context";
import Item_Master_Modal from "@assets/elements/item_master_modal/Item_Master_Moda";

const Excess_Add_LPN = ({ navigation, route }) => {
  const { user_data, warehouse_code, sbin_code } = route.params || {};

  const { item_master_data, is_loading_items } = use_item_master();

  const scanner_input_ref = useRef(null);

  const [loading, set_loading] = useState(false);

  // SCANNED TRANSFER ORDER
  const [to_number, set_to_number] = useState("");
  const [to_data, set_to_data] = useState(null);

  // SCANNED LPN
  const [current_lpn_id, set_current_lpn_id] = useState("");

  // ITEM DETAILS
  const [selected_item, set_selected_item] = useState(null);
  const [qty_input, set_qty_input] = useState("1");
  const [qty_in_kg, set_qty_in_kg] = useState("0");
  const [remarks_input, set_remarks_input] = useState("");

  // MODAL
  const [is_item_modal_visible, set_is_item_modal_visible] = useState(false);

  // SCANNER MODE: TO, LPN, OR FORM
  const [scanner_mode, set_scanner_mode] = useState("TO");

  // HARDWARE SCANNER AUTO FOCUS
  useEffect(() => {
    if (loading || scanner_mode === "FORM") return;

    let focus_timeout;

    const focus_task = InteractionManager.runAfterInteractions(() => {
      focus_timeout = setTimeout(() => {
        scanner_input_ref.current?.clear();
        scanner_input_ref.current?.focus();
      }, 400);
    });

    return () => {
      focus_task.cancel();

      if (focus_timeout) {
        clearTimeout(focus_timeout);
      }
    };
  }, [scanner_mode, loading]);

  // HANDLE TRANSFER ORDER QR SCAN
  const handle_scan_to = async (value) => {
    const clean_to_number = String(value || "")
      .trim()
      .toUpperCase();

    if (!clean_to_number) return;

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const to_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_TRANSFER_ORDER",
        "DATA",
        clean_to_number,
      );

      const to_doc_snap = await getDoc(to_doc_ref);

      if (!to_doc_snap.exists()) {
        Vibration.vibrate([100, 50, 100]);

        Alert.alert(
          "Transfer Order Not Found",
          `Transfer Order ${clean_to_number} does not exist.`,
        );

        return;
      }

      const data = to_doc_snap.data();

      set_to_number(clean_to_number);
      set_to_data(data);

      // PROCEED TO LPN SCANNING
      set_scanner_mode("LPN");

      Vibration.vibrate([50, 100, 50]);
    } catch (error) {
      console.error("Transfer Order Scan Error:", error);

      Alert.alert("Error", "Failed to retrieve Transfer Order information.");
    } finally {
      set_loading(false);
    }
  };

  // HANDLE NEW LPN QR SCAN
  const handle_scan_lpn = async (value) => {
    const clean_lpn_id = String(value || "")
      .trim()
      .toUpperCase();

    if (!clean_lpn_id) return;

    if (!clean_lpn_id.includes("-") || clean_lpn_id.length < 14) {
      Vibration.vibrate([100, 50, 100]);

      Alert.alert("Invalid LPN", "Please scan a valid LPN QR code.");

      return;
    }

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const lpn_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        clean_lpn_id,
      );

      const lpn_doc_snap = await getDoc(lpn_doc_ref);

      if (lpn_doc_snap.exists()) {
        Vibration.vibrate([100, 50, 100]);

        Alert.alert(
          "LPN Already Registered",
          `LPN ${clean_lpn_id} already exists in inventory records.`,
        );

        return;
      }

      set_current_lpn_id(clean_lpn_id);

      // STOP SCANNER AND SHOW INPUT FIELDS
      set_scanner_mode("FORM");

      Vibration.vibrate([50, 100, 50]);
    } catch (error) {
      console.error("LPN Scan Error:", error);

      Alert.alert("Error", "Failed to validate LPN.");
    } finally {
      set_loading(false);
    }
  };

  // HANDLE HARDWARE SCANNER INPUT
  const handle_scanner_submit = (value) => {
    const clean_value = String(value || "").trim();

    if (!clean_value || scanner_mode === "FORM") return;

    if (scanner_mode === "TO") {
      handle_scan_to(clean_value);
    } else if (scanner_mode === "LPN") {
      handle_scan_lpn(clean_value);
    }
  };

  // RESET SCANNING PROCESS
  const handle_reset_scan = () => {
    Alert.alert(
      "Reset Scanning",
      "Are you sure you want to start again? The Transfer Order and LPN will be cleared.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Reset",
          style: "destructive",
          onPress: () => {
            // CLEAR AND BLUR PREVIOUS SCANNER INPUT
            scanner_input_ref.current?.blur();
            scanner_input_ref.current?.clear();

            // RESET TRANSFER ORDER AND LPN
            set_to_number("");
            set_to_data(null);
            set_current_lpn_id("");

            // RESET ITEM DETAILS
            set_selected_item(null);
            set_qty_input("1");
            set_qty_in_kg("0");
            set_remarks_input("");

            // RESTART SCANNING FROM TRANSFER ORDER
            set_scanner_mode("TO");
          },
        },
      ],
    );
  };

  // SAVE NEW EXCESS LPN
  const handle_save_lpn = async () => {
    if (!to_number || !to_data) {
      Alert.alert(
        "Missing Transfer Order",
        "Please scan a valid Transfer Order first.",
      );
      return;
    }

    if (!current_lpn_id) {
      Alert.alert("Missing LPN", "Please scan the new LPN QR code.");
      return;
    }

    if (
      !selected_item?.item_code ||
      !selected_item?.uom_base ||
      !warehouse_code ||
      !sbin_code ||
      !qty_input ||
      Number(qty_input) <= 0
    ) {
      Alert.alert(
        "Missing Info",
        "Please select an item, enter a valid quantity, and verify the target bin location.",
      );
      return;
    }

    set_loading(true);

    const timestamp = format_date(get_date_now());

    const full_name =
      `${user_data?.first_name || ""} ${user_data?.last_name || ""}`.trim() ||
      String(user_data?.username || "ADMIN");

    const target_warehouse = String(warehouse_code).toUpperCase();
    const target_sbin = String(sbin_code).toUpperCase();

    try {
      // RECHECK LPN BEFORE SAVING
      const lpn_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        current_lpn_id,
      );

      const lpn_doc_snap = await getDoc(lpn_doc_ref);

      if (lpn_doc_snap.exists()) {
        throw new Error(`LPN ${current_lpn_id} is already registered.`);
      }

      // RECHECK TRANSFER ORDER
      const to_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_TRANSFER_ORDER",
        "DATA",
        to_number,
      );

      const to_doc_snap = await getDoc(to_doc_ref);

      if (!to_doc_snap.exists()) {
        throw new Error(`Transfer Order ${to_number} no longer exists.`);
      }

      const latest_to_data = to_doc_snap.data();

      const existing_new_excess_list =
        latest_to_data?.new_excess_lpn_list || [];

      const is_duplicate_in_to = existing_new_excess_list.some(
        (item) => String(item?.lpn_id || "") === current_lpn_id,
      );

      if (is_duplicate_in_to) {
        throw new Error(
          `LPN ${current_lpn_id} is already listed under this Transfer Order.`,
        );
      }

      const new_lpn_entry = {
        batch_code: "",
        created_by: String(full_name || "ADMIN"),
        creation_date: String(timestamp),
        expiry_date: "",
        gr_number: "",

        item_code: String(selected_item.item_code).toUpperCase(),
        item_desc: String(selected_item.item_desc || "").toUpperCase(),

        lpn_id: String(current_lpn_id),
        lpn_status: "Available",

        mfg_date: "",
        plant_code: "PL01",
        po_number: "",

        qty_base: Number(qty_input),
        qty_in_kg: Number(qty_in_kg || 0),

        sbin_code: target_sbin,
        sloc_code: "",
        stype_code: "BULK",

        uom_base: String(selected_item.uom_base).toUpperCase(),
        uom_display: String(selected_item.uom_base).toUpperCase(),

        warehouse_code: target_warehouse,

        remarks: String(remarks_input || ""),
      };

      // ENTRY TO BE ADDED TO THE TO DOCUMENT
      const new_excess_lpn_entry = {
        ...new_lpn_entry,
        // EXCESS MATERIAL DETAILS
        to_excess_by: String(full_name),
        to_excess_date: get_iso_date_now(),
      };

      // ATOMIC FIRESTORE BATCH
      const batch = writeBatch(firestore_db);

      // 1. CREATE INVENTORY RECORD
      batch.set(lpn_doc_ref, new_lpn_entry);

      // 2. ADD NEW LPN TO TRANSFER ORDER
      batch.update(to_doc_ref, {
        new_excess_lpn_list: arrayUnion(new_excess_lpn_entry),
      });

      await batch.commit();

      Vibration.vibrate([50, 100, 50]);

      Alert.alert(
        "Success",
        `New excess LPN ${current_lpn_id} has been successfully registered under Transfer Order ${to_number}.`,
        [
          {
            text: "OK",
            onPress: () => navigation.goBack(),
          },
        ],
      );
    } catch (error) {
      console.error("Create Excess LPN Error:", error);

      Alert.alert(
        "Registration Error",
        error?.message || "Failed to register new excess LPN.",
      );
    } finally {
      set_loading(false);
    }
  };

  const is_form_visible = Boolean(to_number && current_lpn_id);

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {loading && (
        <View className="absolute inset-0 z-50 bg-white/60 justify-center items-center">
          <ActivityIndicator size="large" color="#f97316" />
        </View>
      )}

      {/* HIDDEN HARDWARE SCANNER */}
      <TextInput
        ref={scanner_input_ref}
        showSoftInputOnFocus={false}
        editable={!loading && scanner_mode !== "FORM"}
        style={{
          opacity: 0,
          height: 0,
          position: "absolute",
        }}
        onSubmitEditing={(e) => {
          const code = e.nativeEvent.text;

          if (code) {
            handle_scanner_submit(code);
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
            Create Excess LPN
          </Text>

          <Text className="text-slate-500 text-xs">
            Register a new LPN under a Transfer Order
          </Text>
        </View>

        {is_form_visible && (
          <TouchableOpacity
            onPress={handle_reset_scan}
            disabled={loading}
            className="flex-row items-center bg-red-50 border border-red-200 px-3 py-2 rounded-md"
          >
            <RotateCcw size={15} color="#ef4444" />
            <Text className="text-red-600 text-xs font-bold ml-1.5">Reset</Text>
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-6"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* TRANSFER ORDER SCAN */}
          <View className="p-4 bg-white border border-slate-200 rounded-2xl mb-5 shadow-sm">
            <View className="flex-row items-center justify-between mb-3">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-xs text-slate-700 uppercase tracking-wider"
              >
                Transfer Order
              </Text>

              {to_number ? (
                <CheckCircle2 size={18} color="#10b981" />
              ) : scanner_mode === "TO" ? (
                <Text className="text-orange-600 text-xs font-bold">
                  SCANNING
                </Text>
              ) : null}
            </View>

            <View
              className={`border rounded-xl p-4 flex-row items-center ${
                scanner_mode === "TO"
                  ? "bg-orange-50 border-orange-500"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              {to_number ? (
                <CheckCircle2 size={22} color="#10b981" />
              ) : (
                <QrCode size={22} color="#94a3b8" />
              )}

              <View className="flex-1 ml-3">
                <Text className="text-[9px] font-bold text-slate-500 mb-1">
                  SCANNED TRANSFER ORDER
                </Text>

                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className={`text-base ${
                    to_number ? "text-emerald-600" : "text-slate-400"
                  }`}
                >
                  {to_number || "SCAN TO QR CODE"}
                </Text>
              </View>
            </View>

            {!to_number && (
              <Text className="text-slate-400 text-xs mt-3 text-center">
                Scan the Transfer Order QR code using the hardware scanner.
              </Text>
            )}
          </View>

          {/* LPN SCAN - ONLY AVAILABLE AFTER TO SCAN */}
          {to_number && (
            <View className="p-4 bg-white border border-slate-200 rounded-2xl mb-5 shadow-sm">
              <View className="flex-row items-center justify-between mb-3">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-xs text-slate-700 uppercase tracking-wider"
                >
                  New LPN
                </Text>

                {current_lpn_id ? (
                  <CheckCircle2 size={18} color="#10b981" />
                ) : scanner_mode === "LPN" ? (
                  <Text className="text-orange-600 text-xs font-bold">
                    SCANNING
                  </Text>
                ) : null}
              </View>

              <View
                className={`border rounded-xl p-4 flex-row items-center ${
                  scanner_mode === "LPN"
                    ? "bg-orange-50 border-orange-500"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                {current_lpn_id ? (
                  <CheckCircle2 size={22} color="#10b981" />
                ) : (
                  <Barcode size={22} color="#94a3b8" />
                )}

                <View className="flex-1 ml-3">
                  <Text className="text-[9px] font-bold text-slate-500 mb-1">
                    SCANNED LPN ID
                  </Text>

                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className={`text-base ${
                      current_lpn_id ? "text-emerald-600" : "text-slate-400"
                    }`}
                  >
                    {current_lpn_id || "SCAN NEW LPN QR CODE"}
                  </Text>
                </View>
              </View>

              {!current_lpn_id && (
                <Text className="text-slate-400 text-xs mt-3 text-center">
                  Scan the QR code of the new LPN.
                </Text>
              )}
            </View>
          )}

          {/* ITEM INPUT FIELDS - SHOW ONLY AFTER TO AND LPN SCAN */}
          {is_form_visible && (
            <>
              {/* ITEM MASTER SELECTION */}
              <View className="mb-4">
                <Text className="text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                  Item Description
                </Text>

                <TouchableOpacity
                  onPress={() => set_is_item_modal_visible(true)}
                  activeOpacity={0.7}
                  className="bg-slate-50 border border-slate-300 p-4 rounded-xl flex-row justify-between items-center"
                >
                  <View className="flex-1 pr-2">
                    {selected_item ? (
                      <>
                        <Text className="font-black text-base text-slate-900 uppercase">
                          {selected_item.item_code}
                        </Text>

                        <Text
                          className="text-xs font-bold text-slate-500 mt-0.5"
                          numberOfLines={1}
                        >
                          {selected_item.item_desc}
                        </Text>
                      </>
                    ) : (
                      <Text className="font-bold text-base text-slate-400">
                        Tap to select an item...
                      </Text>
                    )}
                  </View>

                  <ChevronDown size={18} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              {/* QTY AND UOM */}
              <View className="flex-row gap-3 mb-6 items-end">
                <View className="flex-1">
                  <Text className="text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                    Qty
                  </Text>

                  <TextInput
                    keyboardType="numeric"
                    className="bg-slate-50 border border-slate-300 p-4 rounded-xl font-bold text-base text-slate-900"
                    value={qty_input}
                    onChangeText={set_qty_input}
                    placeholder="0"
                  />
                </View>

                <View className="flex-1">
                  <Text className="text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                    UOM
                  </Text>

                  <Text className="bg-slate-50 border border-slate-300 p-4 rounded-xl font-bold text-base text-slate-900">
                    {selected_item?.uom_base || ""}
                  </Text>
                </View>
              </View>

              {/* QTY IN KG */}
              <View className="mb-6">
                <Text className="text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                  Qty in KG
                </Text>

                <TextInput
                  keyboardType="numeric"
                  className="bg-slate-50 border border-slate-300 p-4 rounded-xl font-bold text-base text-slate-900"
                  value={qty_in_kg}
                  onChangeText={set_qty_in_kg}
                  placeholder="0"
                />
              </View>

              {/* REMARKS */}
              <View className="mb-6">
                <Text className="text-[10px] font-bold text-slate-500 mb-1 uppercase tracking-wider">
                  Remarks (Optional)
                </Text>

                <TextInput
                  className="bg-slate-50 border border-slate-300 p-4 rounded-xl font-bold text-base text-slate-900"
                  value={remarks_input}
                  onChangeText={set_remarks_input}
                  placeholder="Enter remarks..."
                />
              </View>

              {/* BIN LOCATION */}
              <View className="p-4 bg-slate-50 border border-slate-200 rounded-2xl mb-4">
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-xs text-slate-700 mb-3 uppercase tracking-wider"
                >
                  Target Bin Location
                </Text>

                <View className="flex-row gap-3">
                  <View className="flex-1 bg-white border border-slate-200 rounded-xl p-3">
                    <Text className="text-[9px] font-bold text-slate-500 mb-1">
                      WAREHOUSE
                    </Text>

                    <Text className="text-sm font-black text-slate-800">
                      {warehouse_code || "---"}
                    </Text>
                  </View>

                  <View className="flex-1 bg-white border border-slate-200 rounded-xl p-3">
                    <Text className="text-[9px] font-bold text-slate-500 mb-1">
                      STORAGE BIN
                    </Text>

                    <Text className="text-sm font-black text-slate-800">
                      {sbin_code || "---"}
                    </Text>
                  </View>
                </View>
              </View>

              {/* SUBMIT BUTTONS */}
              <View className="flex-row gap-3 mb-12">
                <TouchableOpacity
                  onPress={handle_save_lpn}
                  disabled={loading}
                  activeOpacity={0.8}
                  className={`flex-1 py-5 rounded-2xl justify-center items-center ${
                    loading ? "bg-orange-300" : "bg-orange-600"
                  }`}
                >
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-white text-base"
                  >
                    Confirm & Save LPN
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => navigation.goBack()}
                  className="w-[110px] bg-slate-100 border border-slate-300 py-5 rounded-2xl justify-center items-center"
                >
                  <Text className="text-slate-500 font-bold text-base">
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ITEM MASTER LOOKUP MODAL */}
      <Item_Master_Modal
        visible={is_item_modal_visible}
        onClose={() => set_is_item_modal_visible(false)}
        item_data={item_master_data}
        is_loading={is_loading_items}
        onSelect={(item) => {
          set_selected_item(item);
          set_is_item_modal_visible(false);
          Vibration.vibrate(30);
        }}
      />
    </SafeAreaView>
  );
};

export default Excess_Add_LPN;
