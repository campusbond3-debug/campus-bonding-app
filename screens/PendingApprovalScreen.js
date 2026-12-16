import React, { useState } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { supabase } from '../lib/supabase';

export default function PendingApprovalScreen({ navigation }) {
  const [checking, setChecking] = useState(false);

  async function checkApprovalStatus() {
    setChecking(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigation.navigate('Welcome');
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('is_approved, account_type')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      if (profile?.is_approved) {
        Alert.alert("Approved!", "Your account has been approved. Welcome!");
        navigation.navigate('Home');
      } else {
        Alert.alert("Still Pending", "Your account is still awaiting admin approval. Please try again later.");
      }
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setChecking(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    navigation.navigate('Welcome');
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.icon}>⏳</Text>
        <Text style={styles.title}>Approval Pending</Text>
        <Text style={styles.subtitle}>
          আপনার Teacher / TA অ্যাকাউন্টটি যাচাই করা হচ্ছে। অ্যাডমিন অনুমোদন দেওয়ার পর আপনি প্ল্যাটফর্মটি ব্যবহার করতে পারবেন।
        </Text>

        <TouchableOpacity style={styles.checkBtn} onPress={checkApprovalStatus} disabled={checking}>
          {checking ? <ActivityIndicator color="#fff" /> : <Text style={styles.checkBtnText}>Check Approval Status</Text>}
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutBtnText}>Logout</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', justifyContent: 'center' },
  content: { padding: 30, alignItems: 'center' },
  icon: { fontSize: 60, marginBottom: 20 },
  title: { fontSize: 26, fontWeight: 'bold', color: '#1e293b', marginBottom: 15 },
  subtitle: { fontSize: 16, color: '#64748b', textAlign: 'center', lineHeight: 24, marginBottom: 40 },
  checkBtn: { backgroundColor: '#8b5cf6', paddingVertical: 15, paddingHorizontal: 30, borderRadius: 12, width: '100%', alignItems: 'center', marginBottom: 15 },
  checkBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  logoutBtn: { paddingVertical: 12, paddingHorizontal: 30 },
  logoutBtnText: { color: '#ef4444', fontSize: 16, fontWeight: 'bold' },
});