package com.lifeflow.entity;

import com.lifeflow.enums.BloodGroup;
import jakarta.persistence.*;

import java.time.LocalDate;

@Entity
@Table(name = "donors", indexes = {
        @Index(name = "idx_donors_blood_group", columnList = "blood_group"),
        @Index(name = "idx_donors_city", columnList = "city")
})
public class Donor extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "blood_group", nullable = false, length = 10)
    private BloodGroup bloodGroup;

    @Column(name = "phone", nullable = false, length = 25)
    private String phone;

    @Column(name = "date_of_birth", nullable = false)
    private LocalDate dateOfBirth;

    @Column(name = "weight_kg", nullable = false)
    private double weightKg;

    @Column(name = "city", nullable = false, length = 100)
    private String city;

    @Column(name = "address", nullable = false, length = 255)
    private String address;

    @Column(name = "last_donation_date")
    private LocalDate lastDonationDate;

    @Column(name = "has_recent_illness", nullable = false)
    private boolean hasRecentIllness = false;

    @Column(name = "has_chronic_condition", nullable = false)
    private boolean hasChronicCondition = false;

    @Column(name = "eligible", nullable = false)
    private boolean eligible = true;

    @Column(name = "eligibility_notes", length = 255)
    private String eligibilityNotes;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public BloodGroup getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(BloodGroup bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public LocalDate getDateOfBirth() {
        return dateOfBirth;
    }

    public void setDateOfBirth(LocalDate dateOfBirth) {
        this.dateOfBirth = dateOfBirth;
    }

    public double getWeightKg() {
        return weightKg;
    }

    public void setWeightKg(double weightKg) {
        this.weightKg = weightKg;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public LocalDate getLastDonationDate() {
        return lastDonationDate;
    }

    public void setLastDonationDate(LocalDate lastDonationDate) {
        this.lastDonationDate = lastDonationDate;
    }

    public boolean isHasRecentIllness() {
        return hasRecentIllness;
    }

    public void setHasRecentIllness(boolean hasRecentIllness) {
        this.hasRecentIllness = hasRecentIllness;
    }

    public boolean isHasChronicCondition() {
        return hasChronicCondition;
    }

    public void setHasChronicCondition(boolean hasChronicCondition) {
        this.hasChronicCondition = hasChronicCondition;
    }

    public boolean isEligible() {
        return eligible;
    }

    public void setEligible(boolean eligible) {
        this.eligible = eligible;
    }

    public String getEligibilityNotes() {
        return eligibilityNotes;
    }

    public void setEligibilityNotes(String eligibilityNotes) {
        this.eligibilityNotes = eligibilityNotes;
    }
}
