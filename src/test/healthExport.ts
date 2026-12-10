/** Testdaten: ein kleiner, realistischer Apple-Health-Export (Aufbau wie export.xml aus iOS 17) */
export const EXPORT_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!-- HealthKit Export Version: 14 -->
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary|ClinicalRecord)*)>
<!ATTLIST HealthData locale CDATA #REQUIRED>
<!ELEMENT Record ((MetadataEntry|HeartRateVariabilityMetadataList)*)>
<!ATTLIST Record type CDATA #REQUIRED unit CDATA #IMPLIED value CDATA #IMPLIED>
]>
<HealthData locale="de_DE">
 <ExportDate value="2026-12-10 09:00:00 +0100"/>
 <Me HKCharacteristicTypeIdentifierDateOfBirth="" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Waage" sourceVersion="3.1" unit="kg" creationDate="2026-12-08 07:31:00 +0100" startDate="2026-12-08 07:30:00 +0100" endDate="2026-12-08 07:30:00 +0100" value="84.6"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Health" sourceVersion="17.1" unit="kg" creationDate="2026-12-09 08:02:00 +0100" startDate="2026-12-09 08:00:00 +0100" endDate="2026-12-09 08:00:00 +0100" value="84.2"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Waage" sourceVersion="3.1" unit="kg" creationDate="2025-01-01 07:31:00 +0100" startDate="2025-01-01 07:30:00 +0100" endDate="2025-01-01 07:30:00 +0100" value="90.1"/>
 <Record type="HKQuantityTypeIdentifierBodyFatPercentage" sourceName="Waage" unit="%" creationDate="2026-12-08 07:31:00 +0100" startDate="2026-12-08 07:30:00 +0100" endDate="2026-12-08 07:30:00 +0100" value="0.183"/>
 <Record type="HKQuantityTypeIdentifierBloodGlucose" sourceName="Messgerät" unit="mmol&lt;180.1558800000541&gt;/L" creationDate="2026-12-09 07:16:00 +0100" startDate="2026-12-09 07:15:00 +0100" endDate="2026-12-09 07:15:00 +0100" value="5.4">
  <MetadataEntry key="HKBloodGlucoseMealTime" value="1"/>
 </Record>
 <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Apple&#160;Watch von Alex" unit="count/min" creationDate="2026-12-09 23:00:00 +0100" startDate="2026-12-09 00:00:00 +0100" endDate="2026-12-09 23:59:00 +0100" value="58"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch" unit="count/min" creationDate="2026-12-09 10:00:00 +0100" startDate="2026-12-09 10:00:00 +0100" endDate="2026-12-09 10:00:00 +0100" value="72"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone von Alex" unit="count" creationDate="2026-12-09 10:00:00 +0100" startDate="2026-12-09 09:00:00 +0100" endDate="2026-12-09 10:00:00 +0100" value="4000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone von Alex" unit="count" creationDate="2026-12-09 18:00:00 +0100" startDate="2026-12-09 17:00:00 +0100" endDate="2026-12-09 18:00:00 +0100" value="3500"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Apple Watch von Alex" unit="count" creationDate="2026-12-09 18:00:00 +0100" startDate="2026-12-09 09:00:00 +0100" endDate="2026-12-09 18:00:00 +0100" value="8100"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="Omron" unit="mmHg" creationDate="2026-12-09 07:20:00 +0100" startDate="2026-12-09 07:20:00 +0100" endDate="2026-12-09 07:20:00 +0100" value="128"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" sourceName="Omron" unit="mmHg" creationDate="2026-12-09 07:20:00 +0100" startDate="2026-12-09 07:20:00 +0100" endDate="2026-12-09 07:20:00 +0100" value="82"/>
 <Correlation type="HKCorrelationTypeIdentifierBloodPressure" sourceName="Omron" creationDate="2026-12-09 07:20:00 +0100" startDate="2026-12-09 07:20:00 +0100" endDate="2026-12-09 07:20:00 +0100">
  <MetadataEntry key="HKWasUserEntered" value="1"/>
  <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" sourceName="Omron" unit="mmHg" creationDate="2026-12-09 07:20:00 +0100" startDate="2026-12-09 07:20:00 +0100" endDate="2026-12-09 07:20:00 +0100" value="82"/>
  <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="Omron" unit="mmHg" creationDate="2026-12-09 07:20:00 +0100" startDate="2026-12-09 07:20:00 +0100" endDate="2026-12-09 07:20:00 +0100" value="128"/>
 </Correlation>
 <Record type="HKQuantityTypeIdentifierDietaryEnergyConsumed" sourceName="YAZIO" unit="kcal" creationDate="2026-12-09 08:30:00 +0100" startDate="2026-12-09 08:30:00 +0100" endDate="2026-12-09 08:30:00 +0100" value="650"/>
 <Record type="HKQuantityTypeIdentifierDietaryProtein" sourceName="YAZIO" unit="g" creationDate="2026-12-09 08:30:00 +0100" startDate="2026-12-09 08:30:00 +0100" endDate="2026-12-09 08:30:00 +0100" value="40"/>
 <Correlation type="HKCorrelationTypeIdentifierFood" sourceName="YAZIO" creationDate="2026-12-09 08:30:00 +0100" startDate="2026-12-09 08:30:00 +0100" endDate="2026-12-09 08:30:00 +0100">
  <Record type="HKQuantityTypeIdentifierDietaryEnergyConsumed" sourceName="YAZIO" unit="kcal" creationDate="2026-12-09 08:30:00 +0100" startDate="2026-12-09 08:30:00 +0100" endDate="2026-12-09 08:30:00 +0100" value="650"/>
  <Record type="HKQuantityTypeIdentifierDietaryProtein" sourceName="YAZIO" unit="g" creationDate="2026-12-09 08:30:00 +0100" startDate="2026-12-09 08:30:00 +0100" endDate="2026-12-09 08:30:00 +0100" value="40"/>
 </Correlation>
 <Correlation type="HKCorrelationTypeIdentifierFood" sourceName="YAZIO" creationDate="2026-12-09 13:00:00 +0100" startDate="2026-12-09 13:00:00 +0100" endDate="2026-12-09 13:00:00 +0100">
  <Record type="HKQuantityTypeIdentifierDietaryEnergyConsumed" sourceName="YAZIO" unit="kcal" creationDate="2026-12-09 13:00:00 +0100" startDate="2026-12-09 13:00:00 +0100" endDate="2026-12-09 13:00:00 +0100" value="900"/>
  <Record type="HKQuantityTypeIdentifierDietaryCarbohydrates" sourceName="YAZIO" unit="g" creationDate="2026-12-09 13:00:00 +0100" startDate="2026-12-09 13:00:00 +0100" endDate="2026-12-09 13:00:00 +0100" value="95.5"/>
  <Record type="HKQuantityTypeIdentifierDietaryFatTotal" sourceName="YAZIO" unit="g" creationDate="2026-12-09 13:00:00 +0100" startDate="2026-12-09 13:00:00 +0100" endDate="2026-12-09 13:00:00 +0100" value="30"/>
 </Correlation>
 <Record type="HKQuantityTypeIdentifierDietaryProtein" sourceName="YAZIO" unit="g" creationDate="2026-12-09 19:00:00 +0100" startDate="2026-12-09 19:00:00 +0100" endDate="2026-12-09 19:00:00 +0100" value="25"/>
 <Record type="HKQuantityTypeIdentifierDietaryProtein" sourceName="YAZIO" unit="g" creationDate="2026-12-09 19:00:00 +0100" startDate="2026-12-09 19:00:00 +0100" endDate="2026-12-09 19:00:00 +0100" value="25"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="52.5" durationUnit="min" sourceName="Lyfta" sourceVersion="2.4" creationDate="2026-12-09 18:53:00 +0100" startDate="2026-12-09 18:00:00 +0100" endDate="2026-12-09 18:52:30 +0100">
  <MetadataEntry key="HKIndoorWorkout" value="1"/>
  <WorkoutEvent type="HKWorkoutEventTypePause" date="2026-12-09 18:20:00 +0100"/>
  <WorkoutActivity uuid="A1" startDate="2026-12-09 18:00:00 +0100" endDate="2026-12-09 18:52:30 +0100" duration="52.5" durationUnit="min">
   <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-12-09 18:00:00 +0100" endDate="2026-12-09 18:52:30 +0100" sum="300" unit="kcal"/>
  </WorkoutActivity>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-12-09 18:00:00 +0100" endDate="2026-12-09 18:52:30 +0100" sum="310.4" unit="kcal"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-12-09 18:00:00 +0100" endDate="2026-12-09 18:52:30 +0100" average="118" minimum="80" maximum="160" unit="count/min"/>
 </Workout>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="30" durationUnit="min" totalDistance="2.5" totalDistanceUnit="km" totalEnergyBurned="120" totalEnergyBurnedUnit="kcal" sourceName="Apple Watch" creationDate="2026-12-08 12:31:00 +0100" startDate="2026-12-08 12:00:00 +0100" endDate="2026-12-08 12:30:00 +0100"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Waage" unit="kg" creationDate="2026-12-11 07:31:00 +0100" startDate="2026-12-11 07:30:00 +0100" endDate="2026-12-11 07:30:00 +0100" value="84.0"/>
 <ActivitySummary dateComponents="2026-12-09" activeEnergyBurned="500" activeEnergyBurnedGoal="600" activeEnergyBurnedUnit="kcal"/>
</HealthData>
`;
