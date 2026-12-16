import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { supabase } from './lib/supabase';

import WelcomeScreen from './screens/WelcomeScreen';
import LoginScreen from './screens/LoginScreen';
import SignUpScreen from './screens/SignUpScreen';
import RoleSelectionScreen from './screens/RoleSelectionScreen';
import PendingApprovalScreen from './screens/PendingApprovalScreen';
import HomeScreen from './screens/HomeScreen';
import MentorListScreen from './screens/MentorListScreen';
import RequestsScreen from './screens/RequestsScreen';
import ConnectionsScreen from './screens/ConnectionsScreen';
import ChatScreen from './screens/ChatScreen';
import ResourcesScreen from './screens/ResourcesScreen';
import UploadResourceScreen from './screens/UploadResourceScreen';
import QABoardScreen from './screens/QABoardScreen';
import AskQuestionScreen from './screens/AskQuestionScreen';
import QuestionDetailsScreen from './screens/QuestionDetailsScreen';
import EventsScreen from './screens/EventsScreen';
import CreateEventScreen from './screens/CreateEventScreen';
import ReportUserScreen from './screens/ReportUserScreen';
import ModerationDashboardScreen from './screens/ModerationDashboardScreen';
import PendingApprovalsScreen from './screens/PendingApprovalsScreen';
import AdminReportsScreen from './screens/AdminReportsScreen';
import AdminManagementScreen from './screens/AdminManagementScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    checkSessionAndRoute();
  }, []);

  async function checkSessionAndRoute() {
    try {
      // ১. সেশন চেক
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();

      if (sessionError || !session) {
        setInitialRoute('Welcome');
        return;
      }

      // ২. প্রোফাইল স্ট্যাটাস চেক
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('is_approved, is_suspended, role, account_type')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profileError) {
        setInitialRoute('Welcome');
        return;
      }

      if (profile?.is_suspended) {
        // সাসপেন্ডেড ইউজার হলে অটো লগআউট
        await supabase.auth.signOut();
        setInitialRoute('Welcome');
      } else if (profile && profile.is_approved === false) {
        // Teacher/TA এবং অনুমোদনের অপেক্ষায় থাকলে
        setInitialRoute('PendingApproval');
      } else if (!profile || !profile.role) {
        // প্রোফাইল বা রোল না থাকলে
        setInitialRoute('RoleSelection');
      } else {
        // সব ঠিক থাকলে সরাসরি হোমে
        setInitialRoute('Home');
      }
    } catch (error) {
      setInitialRoute('Welcome');
    }
  }

  // সেশন চেক হওয়া পর্যন্ত লোডিং স্ক্রিন
  if (!initialRoute) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' }}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="SignUp" component={SignUpScreen} />
        <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} />
        <Stack.Screen name="PendingApproval" component={PendingApprovalScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="MentorList" component={MentorListScreen} />
        <Stack.Screen name="Requests" component={RequestsScreen} />
        <Stack.Screen name="Connections" component={ConnectionsScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="Resources" component={ResourcesScreen} />
        <Stack.Screen name="UploadResource" component={UploadResourceScreen} />
        <Stack.Screen name="QABoard" component={QABoardScreen} />
        <Stack.Screen name="AskQuestion" component={AskQuestionScreen} />
        <Stack.Screen name="QuestionDetails" component={QuestionDetailsScreen} />
        <Stack.Screen name="Events" component={EventsScreen} />
        <Stack.Screen name="CreateEvent" component={CreateEventScreen} />
        <Stack.Screen name="ReportUser" component={ReportUserScreen} />
        <Stack.Screen name="ModerationDashboard" component={ModerationDashboardScreen} />
        <Stack.Screen name="PendingApprovals" component={PendingApprovalsScreen} />
        <Stack.Screen name="AdminReports" component={AdminReportsScreen} />
        <Stack.Screen name="AdminManagement" component={AdminManagementScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}