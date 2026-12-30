import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as Linking from 'expo-linking';
import { supabase } from './lib/supabase';
import { SettingsProvider } from './lib/SettingsContext';

import WelcomeScreen from './screens/WelcomeScreen';
import LoginScreen from './screens/LoginScreen';
import SignUpScreen from './screens/SignUpScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import ResetPasswordScreen from './screens/ResetPasswordScreen';
import RoleSelectionScreen from './screens/RoleSelectionScreen';
import PendingApprovalScreen from './screens/PendingApprovalScreen';
import HomeScreen from './screens/HomeScreen';
import ProfileScreen from './screens/ProfileScreen';
import SettingsScreen from './screens/SettingsScreen';
import LeaderboardScreen from './screens/LeaderboardScreen';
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
import ClubsScreen from './screens/ClubsScreen';
import CreateClubScreen from './screens/CreateClubScreen';
import ClubDetailsScreen from './screens/ClubDetailsScreen';
import ApplyClubScreen from './screens/ApplyClubScreen';
import ClubApplicationsReviewScreen from './screens/ClubApplicationsReviewScreen';
import ManageClubCommitteeScreen from './screens/ManageClubCommitteeScreen';
import ClubChatScreen from './screens/ClubChatScreen';
import ReportUserScreen from './screens/ReportUserScreen';
import ModerationDashboardScreen from './screens/ModerationDashboardScreen';
import PendingApprovalsScreen from './screens/PendingApprovalsScreen';
import AdminReportsScreen from './screens/AdminReportsScreen';
import AdminManagementScreen from './screens/AdminManagementScreen';
import AdminAnalyticsScreen from './screens/AdminAnalyticsScreen';
import QuizScreen from './screens/QuizScreen';
import QuizPlayScreen from './screens/QuizPlayScreen';
import QuizResultsScreen from './screens/QuizResultsScreen';
import QuizWinnersScreen from './screens/QuizWinnersScreen';
import ManageQuizScreen from './screens/ManageQuizScreen';
import StudyRoomsScreen from './screens/StudyRoomsScreen';
import CreateStudyRoomScreen from './screens/CreateStudyRoomScreen';
import StudyRoomChatScreen from './screens/StudyRoomChatScreen';
import StudyRoomMembersScreen from './screens/StudyRoomMembersScreen';
import RandomChatScreen from './screens/RandomChatScreen';
import FunZoneScreen from './screens/FunZoneScreen';
import CreateMemeScreen from './screens/CreateMemeScreen';
import SendAnonymousScreen from './screens/SendAnonymousScreen';
import AddToTvScreen from './screens/AddToTvScreen';
import ManageTvScreen from './screens/ManageTvScreen';

const Stack = createNativeStackNavigator();
export const navigationRef = createNavigationContainerRef();

export default function App() {
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    checkSessionAndRoute();

    const subscription = Linking.addEventListener('url', handleDeepLink);
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    return () => subscription.remove();
  }, []);

  async function handleDeepLink({ url }) {
    if (!url) return;
    if (url.includes('reset-password') || url.includes('type=recovery')) {
      const created = await createSessionFromUrl(url);
      if (created) {
        if (navigationRef.isReady()) navigationRef.navigate('ResetPassword');
        else setInitialRoute('ResetPassword');
      }
    }
  }

  async function createSessionFromUrl(url) {
    try {
      const parsed = new URL(url);
      const code = parsed.searchParams.get('code');
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (!error) return true;
      }
      const hash = parsed.hash?.substring(1);
      if (hash) {
        const params = new URLSearchParams(hash);
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token });
          if (!error) return true;
        }
      }
      return false;
    } catch (e) {
      console.log('Deep link error:', e.message);
      return false;
    }
  }

  async function checkSessionAndRoute() {
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        setInitialRoute('Welcome');
        return;
      }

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
        await supabase.auth.signOut();
        setInitialRoute('Welcome');
      } else if (profile && profile.is_approved === false) {
        setInitialRoute('PendingApproval');
      } else if (!profile || !profile.role) {
        setInitialRoute('RoleSelection');
      } else {
        setInitialRoute('Home');
      }
    } catch (error) {
      setInitialRoute('Welcome');
    }
  }

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' }}>
        <ActivityIndicator size="large" color="#8b5cf6" />
      </View>
    );
  }

  return (
    <SettingsProvider>
      <NavigationContainer ref={navigationRef}>
        <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="SignUp" component={SignUpScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
          <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} />
          <Stack.Screen name="PendingApproval" component={PendingApprovalScreen} />
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="Leaderboard" component={LeaderboardScreen} />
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
          <Stack.Screen name="Clubs" component={ClubsScreen} />
          <Stack.Screen name="CreateClub" component={CreateClubScreen} />
          <Stack.Screen name="ClubDetails" component={ClubDetailsScreen} />
          <Stack.Screen name="ApplyClub" component={ApplyClubScreen} />
          <Stack.Screen name="ClubApplicationsReview" component={ClubApplicationsReviewScreen} />
          <Stack.Screen name="ManageClubCommittee" component={ManageClubCommitteeScreen} />
          <Stack.Screen name="ClubChat" component={ClubChatScreen} />
          <Stack.Screen name="ReportUser" component={ReportUserScreen} />
          <Stack.Screen name="ModerationDashboard" component={ModerationDashboardScreen} />
          <Stack.Screen name="PendingApprovals" component={PendingApprovalsScreen} />
          <Stack.Screen name="AdminReports" component={AdminReportsScreen} />
          <Stack.Screen name="AdminManagement" component={AdminManagementScreen} />
          <Stack.Screen name="AdminAnalytics" component={AdminAnalyticsScreen} />
          <Stack.Screen name="Quiz" component={QuizScreen} />
          <Stack.Screen name="QuizPlay" component={QuizPlayScreen} />
          <Stack.Screen name="QuizResults" component={QuizResultsScreen} />
          <Stack.Screen name="QuizWinners" component={QuizWinnersScreen} />
          <Stack.Screen name="ManageQuiz" component={ManageQuizScreen} />
          <Stack.Screen name="StudyRooms" component={StudyRoomsScreen} />
          <Stack.Screen name="CreateStudyRoom" component={CreateStudyRoomScreen} />
          <Stack.Screen name="StudyRoomChat" component={StudyRoomChatScreen} />
          <Stack.Screen name="StudyRoomMembers" component={StudyRoomMembersScreen} />
          <Stack.Screen name="RandomChat" component={RandomChatScreen} />
          <Stack.Screen name="FunZone" component={FunZoneScreen} />
          <Stack.Screen name="CreateMeme" component={CreateMemeScreen} />
          <Stack.Screen name="SendAnonymous" component={SendAnonymousScreen} />
          <Stack.Screen name="AddToTv" component={AddToTvScreen} />
          <Stack.Screen name="ManageTv" component={ManageTvScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SettingsProvider>
  );
}