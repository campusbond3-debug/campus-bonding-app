import React, { useState } from 'react';
import { StyleSheet, Text, View, SafeAreaView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { supabase } from '../lib/supabase';

export default function RoleSelectionScreen({ navigation }) {
  const [loading, setLoading] = useState(false);

  async function saveRole(selectedRole) {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      Alert.alert("Error", "User not found. Please login again.");
      setLoading(false);
      return;
    }

    // ডেটাবেসে ইউজারের রোল সেভ করা
    const { error } = await supabase
      .from('profiles')
      .insert([{ id: user.id, email: user.email, role: selectedRole }]);

    if (error) {
      Alert.alert('Error', error.message);
      setLoading(false);
    } else {
      setLoading(false);
      navigation.navigate('Home');
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Who are you?</Text>
        <Text style={styles.subtitle}>Select your role to continue</Text>

        <TouchableOpacity style={[styles.card, styles.juniorCard]} onPress={() => saveRole('junior')} disabled={loading}>
          <Text style={styles.cardTitle}>Junior</Text>
          <Text style={styles.cardSubtitle}>Seek guidance & resources</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.card, styles.seniorCard]} onPress={() => saveRole('senior')} disabled={loading}>
          <Text style={styles.cardTitle}>Senior</Text>
          <Text style={styles.cardSubtitle}>Mentor juniors & share knowledge</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.card, styles.teacherCard]} onPress={() => saveRole('teacher')} disabled={loading}>
          <Text style={styles.cardTitle}>Teacher</Text>
          <Text style={styles.cardSubtitle}>Guide students & manage community</Text>
        </TouchableOpacity>

        {loading && <ActivityIndicator size="large" color="#1e3a8a" style={{ marginTop: 20 }} />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#1e3a8a', marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#6b7280', marginBottom: 30 },
  card: {
    width: '100%',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    borderWidth: 2,
  },
  juniorCard: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  seniorCard: { borderColor: '#10b981', backgroundColor: '#ecfdf5' },
  teacherCard: { borderColor: '#f59e0b', backgroundColor: '#fffbeb' },
  cardTitle: { fontSize: 22, fontWeight: 'bold', color: '#1f2937', marginBottom: 5 },
  cardSubtitle: { fontSize: 14, color: '#6b7280' },
});