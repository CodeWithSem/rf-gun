import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Vibration,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ChevronLeft,
  FileText,
  PackageMinus,
  PackageOpen,
  ShieldCheck,
  SquareArrowDown,
} from "lucide-react-native";
import { useIsFocused } from "@react-navigation/native";
import { APP_VERSION } from "../../../constants/variable";

const Production = ({ navigation, route }) => {
  const { user_data } = route.params || {};
  const isFocused = useIsFocused();
  const dummyInputRef = useRef(null);

  useEffect(() => {
    let focusTimer;

    if (isFocused) {
      // Nilalagyan ng maikling delay para siguradong tapos na ang screen transition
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

  // Masterlist ng mga sub-modules sa loob ng Production
  const all_sub_modules = [
    {
      id: "receive_material",
      code: "PROD-R", // Baguhin ang code batay sa system code list mo sa DB kung kailangan
      title: "Receive Material",
      description: "Receive material to specific production machine",
      icon: SquareArrowDown,
      colorClass: "bg-emerald-500",
    },
    {
      id: "dispatch_material",
      code: "PROD-D", // Baguhin ang code batay sa system code list mo sa DB kung kailangan
      title: "Dispatch",
      description: "Dispatch the material that will be used",
      icon: PackageMinus,
      colorClass: "bg-red-500",
    },
    {
      id: "excess_material",
      code: "PROD-EX", // Baguhin ang code batay sa system code list mo sa DB kung kailangan
      title: "Excess",
      description: "Mark the material as excess to specific production machine",
      icon: PackageOpen,
      colorClass: "bg-orange-500",
    },
    {
      id: "view_to_report",
      code: "PROD-TR",
      title: "View Report",
      description: "View transfer order report",
      icon: FileText,
      colorClass: "bg-sky-600",
    },
  ];

  // 🔄 Filter logic base sa user.rf_gun_sub_module comma-separated string
  const filteredSubModules = all_sub_modules.filter((subModule) => {
    if (!user_data?.rf_gun_sub_module) return false;

    const allowedArray = user_data.rf_gun_sub_module
      .split(",")
      .map((item) => item.trim());

    return allowedArray.includes(subModule.code);
  });

  // Helper component para sa mga Buttons/Cards
  const MenuButton = ({
    title,
    description,
    icon: Icon,
    onPress,
    colorClass,
  }) => (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      className="bg-white mx-6 mb-4 p-5 rounded-3xl border border-slate-200 flex-row items-center"
    >
      <View className={`p-4 rounded-2xl ${colorClass} mr-4`}>
        <Icon size={28} color="white" />
      </View>
      <View className="flex-1">
        <Text
          style={{ fontFamily: "Outfit-Bold" }}
          className="text-slate-900 text-lg"
        >
          {title}
        </Text>
        <Text
          style={{ fontFamily: "Outfit-Regular" }}
          className="text-slate-500 text-xs"
        >
          {description}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const [is_alerting, set_is_alerting] = useState(false);

  const handle_stray_scan = (text) => {
    // Kung wala pang text o may alert na nakabukas, huwag gawin ang logic
    if (!text || is_alerting) return;

    // I-set ang flag na "may alert na"
    set_is_alerting(true);
    Vibration.vibrate(50);

    Alert.alert("Invalid Action", "Please select a menu before scanning.", [
      {
        text: "OK",
        onPress: () => {
          dummyInputRef.current?.clear();
          // I-reset ang flag pagkapindot ng OK
          set_is_alerting(false);
          // I-focus ulit para sa susunod na scan
          setTimeout(() => dummyInputRef.current?.focus(), 100);
        },
      },
    ]);
  };

  const navigate_sub_module = (module_id) => {
    navigation.navigate(module_id, {
      user_data: user_data,
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={["top"]}>
      {/* Header */}
      <View className="flex-row items-center px-6 py-4 bg-white border-b border-slate-100 mb-6">
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          className="p-2 -ml-2"
        >
          <ChevronLeft size={24} color="#0f172a" />
        </TouchableOpacity>
        <Text
          style={{ fontFamily: "Outfit-Bold" }}
          className="text-xl text-slate-900 ml-2"
        >
          Production
        </Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} className="flex-1 pt-2">
        {/* Instruction Text */}
        <View className="px-8 mb-6">
          <Text
            style={{ fontFamily: "Outfit-Medium" }}
            className="text-slate-400 text-sm uppercase tracking-widest"
          >
            Select Action
          </Text>
        </View>

        {/* Dynamic Rendering ng mga Pinahintulutang Sub-Modules */}
        {filteredSubModules.map((item) => (
          <MenuButton
            key={item.id}
            title={item.title}
            description={item.description}
            icon={item.icon}
            colorClass={item.colorClass}
            onPress={() => navigate_sub_module(item.id)}
          />
        ))}

        {/* Walang Sub-Modules na Lumabas Fallback */}
        {filteredSubModules.length === 0 && (
          <View className="py-8 items-center justify-center px-6">
            <Text
              style={{ fontFamily: "Outfit-Regular" }}
              className="text-slate-400 text-sm italic text-center"
            >
              No sub-modules assigned to your account for Production.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Footer / Version Info */}
      <View className="py-6 items-center">
        <View className="flex-row items-center bg-slate-200/50 px-4 py-1.5 rounded-full">
          <ShieldCheck size={12} color="#64748b" />
          <Text
            style={{ fontFamily: "Outfit-Medium" }}
            className="text-slate-500 text-[10px] ml-1.5"
          >
            Authorized Access Only {APP_VERSION}
          </Text>
        </View>
      </View>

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

export default Production;
