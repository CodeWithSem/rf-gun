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
  Barcode,
  X,
  QrCode,
  ArrowRightLeft,
  CheckCircle2,
  AlertCircle,
} from "lucide-react-native";
import { useIsFocused } from "@react-navigation/native";

import { firestore_db } from "@assets/scripts/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
} from "firebase/firestore";

// Helper function para sa date formatting: MM-DD-YYYY hh:mm AM/PM
const formatDate = (isoString) => {
  if (!isoString) return "N/A";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";

  hours = hours % 12;
  hours = hours ? hours : 12;
  const strHours = String(hours).padStart(2, "0");

  return `${month}-${day}-${year} ${strHours}:${minutes} ${ampm}`;
};

const Transfer_Material = ({ navigation, route }) => {
  const { user_data } = route.params || {};
  const isFocused = useIsFocused();

  // REFS PARA SA ACTIVE SCANNING MODALS & RF GUN
  const lpn_scanner_ref = useRef(null);
  const to_scanner_ref = useRef(null);

  const [loading, set_loading] = useState(false);

  // DATA STATES
  const [lpn_data, set_lpn_data] = useState(null);
  const [to_data, set_to_data] = useState(null);

  // ACTIVE SCANNING MODAL STATES
  const [is_lpn_modal_visible, set_is_lpn_modal_visible] = useState(false);
  const [is_to_modal_visible, set_is_to_modal_visible] = useState(false);

  // AUTO-FOCUS INTERVAL PARA SA LPN SCAN MODAL
  useEffect(() => {
    let focus_interval;
    if (is_lpn_modal_visible) {
      focus_interval = setInterval(() => {
        lpn_scanner_ref.current?.focus();
      }, 800);
    }
    return () => {
      if (focus_interval) clearInterval(focus_interval);
    };
  }, [is_lpn_modal_visible]);

  // AUTO-FOCUS INTERVAL PARA SA TO SCAN MODAL
  useEffect(() => {
    let focus_interval;
    if (is_to_modal_visible) {
      focus_interval = setInterval(() => {
        to_scanner_ref.current?.focus();
      }, 800);
    }
    return () => {
      if (focus_interval) clearInterval(focus_interval);
    };
  }, [is_to_modal_visible]);

  // 1. SEARCH LPN HANDLER
  const handle_search_lpn = async (val) => {
    const clean_id = val.trim();
    if (!clean_id) return;

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const inventory_ref = collection(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
      );

      const q = query(inventory_ref, where("lpn_id", "==", clean_id));
      const query_snapshot = await getDocs(q);

      if (!query_snapshot.empty) {
        const doc_snap = query_snapshot.docs[0];
        const data = doc_snap.data();

        // Validation: Kailangan may to_number_ref (naka-tag sa isang TO)
        if (!data.to_number_ref || data.to_number_ref.trim() === "") {
          Vibration.vibrate([100, 50, 100]);
          Alert.alert(
            "Invalid LPN",
            `LPN ${clean_id} is not tagged to any Transfer Order (to_number_ref is empty).`,
          );
          set_loading(false);
          return;
        }

        set_lpn_data({ id: doc_snap.id, ...data });
        set_is_lpn_modal_visible(false);
      } else {
        Vibration.vibrate([100, 50, 100]);
        Alert.alert(
          "Not Found",
          `LPN ${clean_id} does not exist in the records.`,
        );
      }
    } catch (e) {
      console.error("Search LPN Error: ", e);
      Alert.alert("Error", "Failed to fetch LPN information.");
    } finally {
      set_loading(false);
    }
  };

  // 2. SEARCH TRANSFER ORDER HANDLER
  const handle_search_to = async (val) => {
    const clean_id = val.trim();
    if (!clean_id) return;

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const to_collection_ref = collection(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_TRANSFER_ORDER",
        "DATA",
      );

      const q = query(to_collection_ref, where("to_number", "==", clean_id));
      const query_snapshot = await getDocs(q);

      if (!query_snapshot.empty) {
        const doc_snap = query_snapshot.docs[0];
        const fetched_to = doc_snap.data();

        // Validation: Huwag payagan kung ang na-scan na TO ay kapareho ng kasalukuyang TO ng LPN
        if (lpn_data && fetched_to.to_number === lpn_data.to_number_ref) {
          Vibration.vibrate([100, 50, 100]);
          Alert.alert(
            "Same Transfer Order",
            `LPN is already tagged to Transfer Order ${fetched_to.to_number}. Please scan a different target TO.`,
          );
          set_loading(false);
          return;
        }

        set_to_data({ id: doc_snap.id, ...fetched_to });
        set_is_to_modal_visible(false);
      } else {
        Vibration.vibrate([100, 50, 100]);
        Alert.alert(
          "Not Found",
          `Transfer Order ${clean_id} does not exist in the records.`,
        );
      }
    } catch (e) {
      console.error("Search TO Error: ", e);
      Alert.alert("Error", "Failed to fetch Transfer Order information.");
    } finally {
      set_loading(false);
    }
  };

  // CONFIRM TRANSFER SUBMISSION
  const handle_confirm_transfer = async () => {
    if (!lpn_data || !to_data) {
      Alert.alert(
        "Incomplete",
        "Please provide both LPN and Target Transfer Order.",
      );
      return;
    }

    set_loading(true);
    Vibration.vibrate(50);

    try {
      const current_timestamp = new Date().toISOString();
      const current_user_name =
        `${user_data?.first_name} ${user_data?.last_name}` || "System User";
      const target_to_number = to_data.to_number;
      const previous_to_number = lpn_data.to_number_ref;

      // ---------------------------------------------------------------------
      // 1. UPDATE PREVIOUS TO DOCUMENT
      // Dito ilalagay ang: to_transfer_by, to_transfer_ref, at to_transfer_date
      // ---------------------------------------------------------------------
      if (previous_to_number) {
        const to_collection_ref = collection(
          firestore_db,
          "DB1_ERP_SYSTEM",
          "TBL_TRANSFER_ORDER",
          "DATA",
        );
        const prev_q = query(
          to_collection_ref,
          where("to_number", "==", previous_to_number),
        );
        const prev_snapshot = await getDocs(prev_q);

        if (!prev_snapshot.empty) {
          const prev_doc_snap = prev_snapshot.docs[0];
          const prev_to_data = prev_doc_snap.data();
          let prev_transfer_list = [...(prev_to_data.transfer_list || [])];

          // Hanapin ang item at palitan ang specific LPN sa loob ng lpn_list
          let updated_prev_list = prev_transfer_list.map((item) => {
            if (
              item.item_code === lpn_data.item_code &&
              Array.isArray(item.lpn_list)
            ) {
              const updated_lpns = item.lpn_list.map((lpn_item) => {
                if (lpn_item.lpn_id === lpn_data.lpn_id) {
                  return {
                    ...lpn_item,
                    to_transfer_by: current_user_name,
                    to_transfer_ref: target_to_number,
                    to_transfer_date: current_timestamp,
                  };
                }
                return lpn_item;
              });
              return { ...item, lpn_list: updated_lpns };
            }
            return item;
          });

          const prev_to_doc_ref = doc(
            firestore_db,
            "DB1_ERP_SYSTEM",
            "TBL_TRANSFER_ORDER",
            "DATA",
            prev_doc_snap.id,
          );

          await updateDoc(prev_to_doc_ref, {
            transfer_list: updated_prev_list,
          });
        }
      }

      // ---------------------------------------------------------------------
      // 2. UPDATE NEW TO DOCUMENT
      // Dito magkakaroon lang dapat ng: to_picked_by at to_picked_date
      // ---------------------------------------------------------------------
      const target_item_code = lpn_data.item_code;
      let new_to_transfer_list = [...(to_data.transfer_list || [])];
      let item_found_index = new_to_transfer_list.findIndex(
        (item) => item.item_code === target_item_code,
      );

      // Construct payload para sa bagong TO (walang to_transfer_* reference)
      const lpn_payload_for_new_to = {
        ...lpn_data,
        to_number_ref: target_to_number,
        to_picked_by: current_user_name,
        to_picked_date: current_timestamp,
        to_received_by: "",
        to_received_date: "",
        to_transfer_by: "",
        to_transfer_ref: "",
        to_transfer_date: "",
      };

      if (item_found_index !== -1) {
        const existing_item = new_to_transfer_list[item_found_index];
        const existing_lpn_list = existing_item.lpn_list || [];

        const lpn_exists_in_to = existing_lpn_list.some(
          (l) => l.lpn_id === lpn_data.lpn_id,
        );

        if (!lpn_exists_in_to) {
          existing_item.lpn_list = [
            ...existing_lpn_list,
            lpn_payload_for_new_to,
          ];
        }
      } else {
        new_to_transfer_list.push({
          item_code: lpn_data.item_code,
          item_desc: lpn_data.item_desc,
          quantity: lpn_data.qty_base,
          uom: lpn_data.uom_base || "KGS",
          transfer_status: "Pending",
          lpn_list: [lpn_payload_for_new_to],
        });
      }

      const new_to_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_TRANSFER_ORDER",
        "DATA",
        to_data.id,
      );

      await updateDoc(new_to_doc_ref, {
        transfer_list: new_to_transfer_list,
      });

      // ---------------------------------------------------------------------
      // 3. UPDATE SPECIFIC LPN DOCUMENT IN TBL_INVENTORY_COUNT/DATA/{lpn_id}
      // ---------------------------------------------------------------------
      const lpn_doc_ref = doc(
        firestore_db,
        "DB1_ERP_SYSTEM",
        "TBL_INVENTORY_COUNT",
        "DATA",
        lpn_data.id,
      );

      await updateDoc(lpn_doc_ref, {
        to_number_ref: target_to_number,
        to_picked_by: current_user_name,
        to_picked_date: current_timestamp,
        to_received_by: "",
        to_received_date: "",
      });

      Vibration.vibrate([50, 100, 50]);
      Alert.alert(
        "Success",
        `LPN ${lpn_data.lpn_id} successfully transferred to TO ${target_to_number}.`,
        [
          {
            text: "OK",
            onPress: () => {
              set_lpn_data(null);
              set_to_data(null);
            },
          },
        ],
      );
    } catch (error) {
      console.error("Transfer Material Error: ", error);
      Alert.alert("Error", "Failed to complete material transfer transaction.");
    } finally {
      set_loading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      {loading && (
        <View className="absolute inset-0 z-50 bg-white/60 justify-center items-center">
          <ActivityIndicator size="large" color="#0284c7" />
        </View>
      )}

      {/* HEADER */}
      <View className="px-6 pb-4 flex-row items-center border-b border-slate-100">
        <TouchableOpacity onPress={() => navigation.goBack()} className="p-2">
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>
        <View className="ml-2 flex-1">
          <Text style={{ fontFamily: "Outfit-Bold" }} className="text-xl">
            Transfer Material
          </Text>
          <Text className="text-slate-500 text-xs">
            Scan LPN then scan target Transfer Order
          </Text>
        </View>
        <ArrowRightLeft size={24} color="#0284c7" />
      </View>

      {/* MAIN CONTENT AREA */}
      <ScrollView
        className="flex-1 bg-slate-50 py-6"
        showsVerticalScrollIndicator={false}
      >
        {/* ================= 1ST BOX: LPN SCAN SECTION ================= */}
        <View className="mx-6 mb-6">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-slate-900 text-sm uppercase tracking-wider mb-2"
          >
            1. Source LPN Information
          </Text>

          {!lpn_data ? (
            <TouchableOpacity
              onPress={() => set_is_lpn_modal_visible(true)}
              activeOpacity={0.7}
              className="bg-white border-2 border-dashed border-sky-300 p-6 rounded-2xl items-center justify-center shadow-sm"
            >
              <View className="bg-sky-50 p-4 rounded-full mb-3">
                <Barcode size={40} color="#0284c7" />
              </View>
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-slate-900 text-base"
              >
                Tap to Scan LPN
              </Text>
              <Text className="text-slate-400 text-xs text-center mt-1">
                Tap here to activate RF gun scanner for LPN barcode (Must be
                tagged to a TO)
              </Text>
            </TouchableOpacity>
          ) : (
            <View className="bg-white p-5 rounded-2xl border border-sky-300 shadow-sm">
              <View className="flex-row justify-between items-start mb-4">
                <View className="flex-1 pr-2">
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sky-600 text-[10px] uppercase tracking-[1px] mb-1"
                  >
                    LPN ID
                  </Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sm text-slate-900"
                  >
                    {lpn_data.lpn_id}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => set_lpn_data(null)}
                  className="bg-slate-100 p-1.5 rounded-full"
                >
                  <X size={16} color="#64748b" />
                </TouchableOpacity>
              </View>

              <View className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5 gap-1.5 mb-3">
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">Item:</Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-slate-800"
                  >
                    {lpn_data.item_code} - {lpn_data.item_desc}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">Quantity:</Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-slate-800"
                  >
                    {lpn_data.qty_base} {lpn_data.uom_base}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">
                    Current TO Tag:
                  </Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-sky-600"
                  >
                    {lpn_data.to_number_ref}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">
                    Warehouse / Bin:
                  </Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-slate-800"
                  >
                    {lpn_data.warehouse_code} ({lpn_data.sbin_code})
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center justify-end">
                <CheckCircle2 size={14} color="#10b981" />
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-[11px] text-emerald-600 ml-1"
                >
                  LPN Verified & Ready
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* ================= 2ND BOX: TARGET TRANSFER ORDER SECTION ================= */}
        <View className="mx-6 mb-6">
          <Text
            style={{ fontFamily: "Outfit-Bold" }}
            className="text-slate-900 text-sm uppercase tracking-wider mb-2"
          >
            2. Target Transfer Order
          </Text>

          {!to_data ? (
            <TouchableOpacity
              disabled={!lpn_data}
              onPress={() => set_is_to_modal_visible(true)}
              activeOpacity={0.7}
              className={`bg-white border-2 border-dashed p-6 rounded-2xl items-center justify-center shadow-sm ${
                !lpn_data ? "opacity-50 border-slate-200" : "border-sky-300"
              }`}
            >
              <View className="bg-sky-50 p-4 rounded-full mb-3">
                <QrCode size={40} color="#0284c7" />
              </View>
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-slate-900 text-base"
              >
                {lpn_data ? "Tap to Scan Target TO" : "Scan LPN First"}
              </Text>
              <Text className="text-slate-400 text-xs text-center mt-1">
                {lpn_data
                  ? "Tap here to activate RF gun scanner for target TO QR code"
                  : "Please scan a valid LPN before selecting the target Transfer Order"}
              </Text>
            </TouchableOpacity>
          ) : (
            <View className="bg-white p-5 rounded-2xl border border-sky-300 shadow-sm">
              <View className="flex-row justify-between items-start mb-4">
                <View className="flex-1 pr-2">
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sky-600 text-[10px] uppercase tracking-[1px] mb-1"
                  >
                    Target TO Number
                  </Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-sm text-slate-900"
                  >
                    {to_data.to_number}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => set_to_data(null)}
                  className="bg-slate-100 p-1.5 rounded-full"
                >
                  <X size={16} color="#64748b" />
                </TouchableOpacity>
              </View>

              <View className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5 gap-1.5 mb-3">
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">Movement Type:</Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-slate-800"
                  >
                    {to_data.move_type_desc || "N/A"}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">Requested By:</Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-slate-800"
                  >
                    {to_data.created_by || "N/A"}
                  </Text>
                </View>
                <View className="flex-row justify-between">
                  <Text className="text-xs text-slate-500">Status:</Text>
                  <Text
                    style={{ fontFamily: "Outfit-Bold" }}
                    className="text-xs text-sky-600"
                  >
                    {to_data.to_status || "Pending"}
                  </Text>
                </View>
              </View>

              <View className="flex-row items-center justify-end">
                <CheckCircle2 size={14} color="#10b981" />
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-[11px] text-emerald-600 ml-1"
                >
                  Target TO Verified
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* ================= ACTION BUTTONS ================= */}
        {lpn_data && to_data && (
          <View className="mx-6 mb-10 flex-row gap-3">
            <TouchableOpacity
              onPress={() => {
                set_lpn_data(null);
                set_to_data(null);
              }}
              activeOpacity={0.7}
              className="flex-1 bg-white border border-slate-300 py-4 rounded-2xl items-center"
            >
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-slate-600"
              >
                Cancel
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handle_confirm_transfer}
              activeOpacity={0.7}
              className="flex-1 bg-sky-600 py-4 rounded-2xl items-center justify-center shadow-sm"
            >
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-white"
              >
                Confirm Transfer
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* ================= MODAL SCANNING WINDOW FOR LPN ================= */}
      <Modal visible={is_lpn_modal_visible} transparent animationType="fade">
        <View className="flex-1 bg-black/70 justify-center items-center px-6">
          <TextInput
            ref={lpn_scanner_ref}
            showSoftInputOnFocus={false}
            style={{ opacity: 0, height: 0, position: "absolute" }}
            onSubmitEditing={(e) => {
              const code = e.nativeEvent.text;
              if (code) {
                handle_search_lpn(code);
                lpn_scanner_ref.current?.clear();
              }
            }}
            blurOnSubmit={false}
          />

          <View className="bg-white w-full rounded-[30px] p-6 items-center max-w-sm shadow-xl">
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-xl text-slate-900 mb-1"
            >
              Scan LPN QR
            </Text>
            <Text className="text-slate-400 text-xs text-center mb-6 px-4">
              Aim your hardware scanner weapon at the LPN label now.
            </Text>

            <View className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 mb-6">
              <View className="items-center py-6">
                {loading ? (
                  <ActivityIndicator size="large" color="#0284c7" />
                ) : (
                  <>
                    <AlertCircle size={40} color="#94a3b8" />
                    <Text className="text-xs text-slate-400 font-bold tracking-wide mt-2">
                      SCANNING LPN...
                    </Text>
                  </>
                )}
              </View>
            </View>

            <View className="w-full">
              <TouchableOpacity
                onPress={() => set_is_lpn_modal_visible(false)}
                className="w-full bg-slate-100 py-4 rounded-xl justify-center items-center"
              >
                <Text className="text-slate-500 font-bold text-sm">Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================= MODAL SCANNING WINDOW FOR TRANSFER ORDER ================= */}
      <Modal visible={is_to_modal_visible} transparent animationType="fade">
        <View className="flex-1 bg-black/70 justify-center items-center px-6">
          <TextInput
            ref={to_scanner_ref}
            showSoftInputOnFocus={false}
            style={{ opacity: 0, height: 0, position: "absolute" }}
            onSubmitEditing={(e) => {
              const code = e.nativeEvent.text;
              if (code) {
                handle_search_to(code);
                to_scanner_ref.current?.clear();
              }
            }}
            blurOnSubmit={false}
          />

          <View className="bg-white w-full rounded-[30px] p-6 items-center max-w-sm shadow-xl">
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-xl text-slate-900 mb-1"
            >
              Scan Target TO QR
            </Text>
            <Text className="text-slate-400 text-xs text-center mb-6 px-4">
              Aim your hardware scanner weapon at the Transfer Order QR code
              now.
            </Text>

            <View className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 mb-6">
              <View className="items-center py-6">
                {loading ? (
                  <ActivityIndicator size="large" color="#0284c7" />
                ) : (
                  <>
                    <AlertCircle size={40} color="#94a3b8" />
                    <Text className="text-xs text-slate-400 font-bold tracking-wide mt-2">
                      SCANNING TRANSFER ORDER...
                    </Text>
                  </>
                )}
              </View>
            </View>

            <View className="w-full">
              <TouchableOpacity
                onPress={() => set_is_to_modal_visible(false)}
                className="w-full bg-slate-100 py-4 rounded-xl justify-center items-center"
              >
                <Text className="text-slate-500 font-bold text-sm">Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default Transfer_Material;
