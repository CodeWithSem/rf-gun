import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  StatusBar,
  Vibration,
  Alert,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  User,
  ChevronRight,
  LogOut,
  PackageCheck,
  ClipboardList,
  Pickaxe,
  QrCode,
  Warehouse,
  AlertCircle,
  Cpu,
  PackageMinus,
} from "lucide-react-native";
import { useIsFocused } from "@react-navigation/native";

const Dashboard = ({ route, navigation }) => {
  const { user } = route.params;
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const isFocused = useIsFocused();
  const dummyInputRef = useRef(null);

  useEffect(() => {
    let focusTimer;

    if (isFocused) {
      focusTimer = setTimeout(() => {
        dummyInputRef.current?.focus();
      }, 300);
    } else {
      dummyInputRef.current?.blur();
    }

    return () => {
      if (focusTimer) clearTimeout(focusTimer);
    };
  }, [isFocused]);

  // Masterlist ng mga modules
  const all_modules = [
    {
      id: "lpn_management",
      code: "LPNM",
      name: "LPN Management",
      desc: "Search, Create, Update, and Remove LPNs",
      icon: <QrCode size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "whse_management",
      code: "WHM",
      name: "Warehouse Management",
      desc: "View and manage warehouse",
      icon: <Warehouse size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "transfer_order",
      code: "TRO",
      name: "Transfer Order",
      desc: "View and process assigned tasks",
      icon: <ClipboardList size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "production",
      code: "PROD",
      name: "Production",
      desc: "Receive and Dispatch of Materials",
      icon: <Pickaxe size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "mach_management",
      code: "MACHM",
      name: "Machine Management",
      desc: "View and manage warehouse",
      icon: <Cpu size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "finish_goods",
      code: "FG",
      name: "Finish Goods",
      desc: "LPN Registration for Finish Goods",
      icon: <PackageCheck size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "wip",
      code: "WIP",
      name: "Work-In-Progress",
      desc: "LPN Registration for WIP items",
      icon: <PackageCheck size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
    {
      id: "outbound",
      code: "OUT",
      name: "Outbound",
      desc: "Picking and dispatching process for outbound",
      icon: <PackageMinus size={24} color="#0284c7" />,
      color: "bg-sky-50",
      borderColor: "border-sky-100",
    },
  ];

  // 🔄 Filter logic base sa user.rf_gun_module comma-separated string
  const filteredModules = all_modules.filter((module) => {
    if (!user?.rf_gun_module) return false;

    const allowedArray = user.rf_gun_module
      .split(",")
      .map((item) => item.trim());

    const isModuleAllowed = allowedArray.includes(module.code);

    if (module.code === "FG") {
      return isModuleAllowed;
    }

    return isModuleAllowed;
  });

  // Dynamic layout flag: True kapag higit sa 4 ang naka-assign na modules
  const isMultiColumn = filteredModules.length > 4;

  const handleLogout = () => {
    setShowLogoutModal(false);
    navigation.replace("Login");
  };

  const navigate_module = (module_id) => {
    if (
      module_id === "transfer_order" ||
      module_id === "production" ||
      module_id === "lpn_management" ||
      module_id === "whse_management" ||
      module_id === "mach_management" ||
      module_id === "finish_goods" ||
      module_id === "wip" ||
      module_id === "outbound"
    ) {
      navigation.navigate(module_id, { user_data: user });
    } else {
      alert("Under Maintenance: This module will be available soon.");
    }
  };

  const [is_alerting, set_is_alerting] = useState(false);

  const handle_stray_scan = (text) => {
    if (!text || is_alerting) return;

    set_is_alerting(true);
    Vibration.vibrate(50);

    Alert.alert("Invalid Action", "Please select a menu before scanning.", [
      {
        text: "OK",
        onPress: () => {
          dummyInputRef.current?.clear();
          set_is_alerting(false);
          setTimeout(() => dummyInputRef.current?.focus(), 100);
        },
      },
    ]);
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

      <ScrollView className="flex-1 px-6" showsVerticalScrollIndicator={false}>
        {/* 1. Header Section */}
        <View className="flex-row items-center justify-between mt-8 mb-8">
          <View className="flex-row items-center">
            <View className="bg-white p-3 rounded-xl border border-slate-200">
              <User size={28} color="#64748b" />
            </View>
            <View className="ml-4">
              <Text
                style={{ fontFamily: "Outfit-Bold" }}
                className="text-2xl text-slate-900"
              >
                {user.first_name} {user.last_name}
              </Text>
              <View className="flex-row items-center mt-1">
                <Text
                  style={{ fontFamily: "Outfit-Regular" }}
                  className="text-slate-500 uppercase text-[10px] tracking-[2px]"
                >
                  {user.username}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* 2. Operational Modules List */}
        <Text
          style={{ fontFamily: "Outfit-Bold" }}
          className="text-slate-400 text-[11px] uppercase tracking-widest mb-4 ml-1"
        >
          WMS Operations Menu
        </Text>

        <View className="pb-10">
          {/* CONDITIONAL LAYOUT: 2-COLUMN GRID (WITHOUT DESC) VS SINGLE COLUMN ROW (WITH DESC) */}
          {isMultiColumn ? (
            /* 2-COLUMN GRID LAYOUT (PAG MORE THAN 4: WALANG DESCRIPTION) */
            <View className="flex-row flex-wrap justify-between">
              {filteredModules.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.7}
                  onPress={() => navigate_module(item.id)}
                  style={{ width: "48%" }}
                  className="bg-white p-4 rounded-2xl mb-4 border border-slate-200 flex-col justify-between"
                >
                  <View className="flex-row justify-between items-start">
                    <View
                      className={`${item.color} w-12 h-12 rounded-xl items-center justify-center border ${item.borderColor}`}
                    >
                      {item.icon}
                    </View>
                    <View className="bg-slate-50 p-1.5 rounded-full">
                      <ChevronRight size={16} color="#cbd5e1" />
                    </View>
                  </View>

                  <View className="mt-4">
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-slate-900 text-sm leading-5"
                      numberOfLines={2}
                    >
                      {item.name}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            /* SINGLE COLUMN LAYOUT (PAG 4 OR LESS: MAY DESCRIPTION) */
            <View>
              {filteredModules.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.7}
                  onPress={() => navigate_module(item.id)}
                  className="bg-white p-4 rounded-xl mb-4 flex-row items-center border border-slate-200"
                >
                  {/* Colored Icon Box */}
                  <View
                    className={`${item.color} w-14 h-14 rounded-xl items-center justify-center border ${item.borderColor}`}
                  >
                    {item.icon}
                  </View>

                  <View className="flex-1 ml-4">
                    <Text
                      style={{ fontFamily: "Outfit-Bold" }}
                      className="text-slate-900 text-base"
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={{ fontFamily: "Outfit-Regular" }}
                      className="text-slate-500 text-xs mt-0.5"
                    >
                      {item.desc}
                    </Text>
                  </View>

                  <View className="bg-slate-50 p-2 rounded-full">
                    <ChevronRight size={18} color="#cbd5e1" />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Walang Modules na Lumabas Fallback */}
          {filteredModules.length === 0 && (
            <View className="py-8 items-center justify-center">
              <Text
                style={{ fontFamily: "Outfit-Regular" }}
                className="text-slate-400 text-sm italic"
              >
                No modules assigned to your account.
              </Text>
            </View>
          )}

          {/* LOGOUT BUTTON */}
          <TouchableOpacity
            onPress={() => setShowLogoutModal(true)}
            className="mt-4 flex-row items-center justify-center py-5 border border-red-200 rounded-xl bg-red-50/50"
          >
            <LogOut size={18} color="#ef4444" />
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-red-500 text-base tracking-[1px] ml-2"
            >
              LOGOUT
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal visible={showLogoutModal} transparent animationType="fade">
        <View className="flex-1 bg-slate-900/60 justify-center items-center px-8">
          <View className="bg-white w-full rounded-[40px] p-8 items-center">
            <View className="bg-red-50 p-5 rounded-full mb-4">
              <AlertCircle size={44} color="#ef4444" />
            </View>
            <Text
              style={{ fontFamily: "Outfit-Bold" }}
              className="text-2xl text-slate-900 text-center"
            >
              Logout
            </Text>
            <Text
              style={{ fontFamily: "Outfit-Regular" }}
              className="text-slate-500 text-center mt-2 mb-8 text-base"
            >
              Are you sure you want to end your session?
            </Text>
            <View className="w-full">
              <TouchableOpacity
                onPress={handleLogout}
                className="bg-red-500 w-full py-5 rounded-xl items-center shadow-lg shadow-red-200"
              >
                <Text
                  style={{ fontFamily: "Outfit-Bold" }}
                  className="text-white text-lg"
                >
                  Confirm Logout
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowLogoutModal(false)}
                className="w-full py-4 rounded-xl items-center mt-2"
              >
                <Text
                  style={{ fontFamily: "Outfit-SemiBold" }}
                  className="text-slate-400 text-lg"
                >
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Hardware Scanner Interceptor */}
      <TextInput
        ref={dummyInputRef}
        showSoftInputOnFocus={false}
        style={{ opacity: 0, height: 0, position: "absolute" }}
        value=""
        onSubmitEditing={(e) => {
          handle_stray_scan(e.nativeEvent.text);
        }}
        blurOnSubmit={false}
      />
    </SafeAreaView>
  );
};

export default Dashboard;
