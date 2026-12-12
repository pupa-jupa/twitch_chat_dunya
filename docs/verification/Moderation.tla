------------------------- MODULE Moderation -------------------------
EXTENDS Naturals
CONSTANT Legacy

\* One subscription. Zero denotes an absent field or no prior cutoff.
Names == {1, 2}
IDs == {1, 2}
Authors == Names \X (IDs \cup {0})
Times == {1, 2}

VARIABLES room, login, uid, untagged, oracle, undatedOK, retainedOK

Max(a,b) == IF a >= b THEN a ELSE b
Init ==
  /\ room = 0
  /\ login = [n \in Names |-> 0]
  /\ uid = [i \in IDs |-> 0]
  /\ untagged = [n \in Names |-> 0]
  /\ oracle = [n \in Names |-> [i \in IDs \cup {0} |-> 0]]
  /\ undatedOK = TRUE
  /\ retainedOK = TRUE

\* Direct specification. Classify the clear first, independently of storage.
Covers(cn,ci,n,i) ==
  IF ci = 0 THEN cn = 0 \/ cn = n
  ELSE IF i = 0 THEN cn = n ELSE ci = i

Cutoff(n,i) == Max(room,Max(login[n], IF i = 0 THEN untagged[n] ELSE uid[i]))
Matches(cn,ci,n,i) ==
  (cn = 0 /\ ci = 0) \/ (IF ci # 0 /\ i # 0 THEN ci = i ELSE cn = n)

\* A clear is atomic. An undated row may have arrived immediately before
\* any clear. A visible dated row must have exceeded the previous cutoff.
Clear(cn,ci,t) ==
  LET skip == t <= room \/ (Legacy /\
                (IF ci # 0 THEN t <= uid[ci] ELSE cn # 0 /\ t <= login[cn]))
      applies(n,i) == ~skip /\ Matches(cn,ci,n,i)
      nextMax(n,i) == IF Covers(cn,ci,n,i) THEN Max(t,oracle[n][i]) ELSE oracle[n][i]
  IN /\ oracle' = [n \in Names |-> [i \in IDs \cup {0} |-> nextMax(n,i)]]
     /\ undatedOK' = (\A <<n,i>> \in Authors :
            (applies(n,i) /\ (Legacy \/ t > Cutoff(n,i))) = (nextMax(n,i) > oracle[n][i]))
     /\ retainedOK' = (\A <<n,i>> \in Authors : \A stamp \in 1..3 :
            stamp > oracle[n][i] =>
            ((applies(n,i) /\ stamp <= t) = (stamp <= nextMax(n,i))))
     /\ room' = IF ~skip /\ cn = 0 /\ ci = 0 THEN t ELSE room
     /\ login' = IF ~skip /\ cn # 0 /\ ci = 0
                    THEN [login EXCEPT ![cn] = Max(@,t)] ELSE login
     /\ uid' = IF ~skip /\ ci # 0 THEN [uid EXCEPT ![ci] = Max(@,t)] ELSE uid
     /\ untagged' = IF ~skip /\ cn # 0 /\ ci # 0
                       THEN [untagged EXCEPT ![cn] = Max(@,t)] ELSE untagged

ClearRoom == \E t \in Times : Clear(0,0,t)
ClearLogin == \E n \in Names, t \in Times : Clear(n,0,t)
ClearID == \E n \in Names \cup {0}, i \in IDs, t \in Times : Clear(n,i,t)
Next == ClearRoom \/ ClearLogin \/ ClearID

LateDeliveryCutoff == \A <<n,i>> \in Authors : Cutoff(n,i) = oracle[n][i]
UndatedOnlyOnAdvance == undatedOK
VisibleDatedRows == retainedOK
=====================================================================
